import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import {
  selectRows,
  selectOne,
  insertRow,
  updateById,
  recordAuditLogEntry,
  createNotificationRecord,
  computeAdherenceMetrics,
} from '../repositories/db.js';
import { findPatientByProfileId } from '../services/authLookup.js';
import { checkinSchema, measurementSchema, caregiverSchema, aiChatSchema } from '../validators/schemas.js';
import { answerPatientRecoveryQuestion } from '../../../ai-service/rag/ragPipeline.js';

export async function getPatientDashboard(req, res, next) {
  try {
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    const [
      rawPlans,
      activePrescriptions,
      rawCaregivers,
      rawTasks,
      rawAppointments,
      checkins,
      measurements,
      approvedDocuments,
      assignments,
      notifications,
    ] = await Promise.all([
      // Patients NEVER receive DRAFT plans
      selectRows('recovery_plans', {
        filters: { patient_id: patient.id },
        inFilters: { status: ['ACTIVE', 'COMPLETED'] },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('prescriptions', {
        filters: { patient_id: patient.id, status: 'ACTIVE' },
        orderBy: 'medicine_name',
        ascending: true,
      }),
      selectRows('caregiver_groups', { filters: { patient_id: patient.id } }),
      selectRows('care_tasks', { filters: { patient_id: patient.id } }),
      selectRows('appointments', {
        filters: { patient_id: patient.id },
        orderBy: 'scheduled_at',
        ascending: true,
      }),
      selectRows('patient_checkins', {
        filters: { patient_id: patient.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('health_measurements', {
        filters: { patient_id: patient.id },
        orderBy: 'recorded_at',
        ascending: true,
      }),
      // Only explicitly doctor-approved & patient-visible medical documents
      selectRows('medical_documents', {
        filters: { patient_id: patient.id, is_patient_visible: true, status: 'APPROVED' },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('doctor_patient_assignments', { filters: { patient_id: patient.id, status: 'ACTIVE' } }),
      selectRows('notifications', {
        filters: { user_id: req.user.id },
        orderBy: 'created_at',
        ascending: false,
        limit: 20,
      }),
    ]);

    const doctorIds = [
      ...new Set([
        ...rawPlans.map((p) => p.doctor_id),
        ...rawAppointments.map((a) => a.doctor_id),
        ...assignments.map((a) => a.doctor_id),
      ].filter(Boolean)),
    ];
    const hospitalIds = [
      ...new Set([
        ...rawPlans.map((p) => p.hospital_id),
        ...rawAppointments.map((a) => a.hospital_id),
        ...assignments.map((a) => a.hospital_id),
      ].filter(Boolean)),
    ];

    const [doctors, hospitals] = await Promise.all([
      doctorIds.length ? selectRows('doctors', { inFilters: { id: doctorIds } }) : [],
      hospitalIds.length ? selectRows('hospitals', { inFilters: { id: hospitalIds } }) : [],
    ]);
    const docProfileIds = [...new Set(doctors.map((d) => d.profile_id).filter(Boolean))];
    const docProfiles = docProfileIds.length
      ? await selectRows('profiles', { inFilters: { id: docProfileIds } })
      : [];

    const doctorMap = new Map(doctors.map((d) => [d.id, d]));
    const hospitalMap = new Map(hospitals.map((h) => [h.id, h]));
    const docProfileMap = new Map(docProfiles.map((p) => [p.id, p]));

    const activePlans = rawPlans
      .sort((a, b) => new Date(b.approved_at || b.created_at) - new Date(a.approved_at || a.created_at))
      .map((rp) => {
        const doctor = doctorMap.get(rp.doctor_id);
        const docProfile = doctor ? docProfileMap.get(doctor.profile_id) : null;
        const hospital = hospitalMap.get(rp.hospital_id);
        return {
          ...rp,
          doctor_name: docProfile?.full_name || 'Assigned Physician',
          doctor_specialization: doctor?.specialization || '',
          hospital_name: hospital?.name || 'Hospital',
        };
      });

    const caregivers = rawCaregivers.filter((c) => c.status !== 'REVOKED');
    const caregiverMap = new Map(caregivers.map((c) => [c.id, c]));

    const tasks = rawTasks
      .sort((a, b) => {
        if (a.scheduled_date !== b.scheduled_date) return String(b.scheduled_date).localeCompare(String(a.scheduled_date));
        return String(a.scheduled_time).localeCompare(String(b.scheduled_time));
      })
      .map((t) => ({
        ...t,
        assigned_caregiver_name: caregiverMap.get(t.assigned_caregiver_id)?.caregiver_name || 'Self / Unassigned',
      }));

    const today = new Date().toISOString().slice(0, 10);
    const todaysTasks = tasks.filter((t) => t.scheduled_date === today);

    const appointments = rawAppointments.map((apt) => {
      const doctor = doctorMap.get(apt.doctor_id);
      const dProfile = doctor ? docProfileMap.get(doctor.profile_id) : null;
      const hospital = hospitalMap.get(apt.hospital_id);
      return {
        ...apt,
        doctor_name: dProfile?.full_name || 'Doctor',
        hospital_name: hospital?.name || 'Hospital',
      };
    });

    const careTeam = assignments.map((a) => {
      const doctor = doctorMap.get(a.doctor_id);
      const dProfile = doctor ? docProfileMap.get(doctor.profile_id) : null;
      const hospital = hospitalMap.get(a.hospital_id);
      return {
        assignment_id: a.id,
        doctor_name: dProfile?.full_name || 'Doctor',
        specialization: doctor?.specialization || '',
        care_role: a.care_role,
        hospital_name: hospital?.name || '',
        hospital_phone: hospital?.contact_phone || '',
      };
    });

    return res.json({
      patient,
      careTeam,
      activePlans,
      primaryPlan: activePlans[0] || null,
      activePrescriptions,
      todaysTasks,
      allTasks: tasks,
      adherence: computeAdherenceMetrics(tasks),
      appointments,
      checkins,
      measurements,
      approvedDocuments,
      caregivers,
      notifications,
    });
  } catch (err) {
    return next(err);
  }
}

export async function acceptPatientInvitation(req, res, next) {
  try {
    const { invitation_code } = req.body || {};
    if (!invitation_code || !String(invitation_code).trim()) {
      return res.status(400).json({ error: 'Enter a valid invitation code.' });
    }

    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    const normalizedCode = String(invitation_code).trim().toUpperCase();
    const invitation = await selectOne('patient_invitations', { invitation_code: normalizedCode });

    if (!invitation) {
      return res.status(404).json({ error: 'Invitation code not found.' });
    }
    if (invitation.accepted_by_patient_id && invitation.accepted_by_patient_id !== patient.id) {
      return res.status(403).json({ error: 'This activation code belongs to a different patient account.' });
    }
    if (invitation.status !== 'PENDING') {
      return res.status(400).json({ error: `This invitation code is already ${invitation.status}.` });
    }
    if (new Date(invitation.expires_at) < new Date()) {
      await updateById('patient_invitations', invitation.id, { status: 'EXPIRED' });
      return res.status(400).json({ error: 'This invitation code has expired.' });
    }

    const hospital = await selectOne('hospitals', { id: invitation.hospital_id });
    if (!hospital || hospital.verification_status !== 'VERIFIED') {
      return res.status(403).json({ error: 'Hospital is not currently verified.' });
    }

    await updateById('patient_invitations', invitation.id, {
      status: 'ACCEPTED',
      accepted_by_patient_id: patient.id,
    });

    const existingLink = await selectOne('patient_hospital_links', {
      patient_id: patient.id,
      hospital_id: hospital.id,
    });
    if (!existingLink) {
      await insertRow('patient_hospital_links', {
        id: uuidv4(),
        patient_id: patient.id,
        hospital_id: hospital.id,
        admission_reference: invitation.admission_reference,
        discharge_date: new Date().toISOString().slice(0, 10),
        status: 'DISCHARGED',
        linked_at: new Date().toISOString(),
      });
    }

    if (invitation.doctor_id) {
      const existingAssign = await selectOne('doctor_patient_assignments', {
        doctor_id: invitation.doctor_id,
        patient_id: patient.id,
        hospital_id: hospital.id,
      });
      if (!existingAssign) {
        await insertRow('doctor_patient_assignments', {
          id: uuidv4(),
          doctor_id: invitation.doctor_id,
          patient_id: patient.id,
          hospital_id: hospital.id,
          care_role: 'Assigned Recovery Physician',
          status: 'ACTIVE',
          assigned_by: invitation.created_by,
          assigned_at: new Date().toISOString(),
        });
      }

      const doctor = await selectOne('doctors', { id: invitation.doctor_id });
      if (doctor) {
        await createNotificationRecord({
          userId: doctor.profile_id,
          category: 'GENERAL',
          title: `Patient Linked to Your Care Team: ${req.user.full_name}`,
          message: `${req.user.full_name} accepted discharge code ${invitation.invitation_code} (${hospital.name}). You may now upload their discharge summary.`,
          relatedEntityType: 'patient',
          relatedEntityId: patient.id,
        });
      }
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'PATIENT_CARE_TEAM_LINKED',
      entityType: 'patient_hospital_link',
      entityId: patient.id,
      newValue: {
        hospital_id: hospital.id,
        doctor_id: invitation.doctor_id,
        code: invitation.invitation_code,
      },
      reason: 'Patient accepted secure hospital/doctor discharge invitation code.',
    });

    return res.json({
      message: `Successfully linked to ${hospital.name} and your assigned recovery physician.`,
      hospital_name: hospital.name,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateCareTaskStatus(req, res, next) {
  try {
    const { taskId } = req.params;
    const { status, notes } = req.body || {};

    // Strictly forbid patients from tampering with prescription dosage fields
    if (req.body.dosage || req.body.medicine_name || req.body.frequency) {
      return res.status(403).json({
        error: 'Patients cannot modify prescribed medication names, dosages, or frequencies.',
      });
    }

    if (!['PENDING', 'COMPLETED', 'MISSED'].includes(status)) {
      return res.status(400).json({ error: 'Task status must be PENDING, COMPLETED, or MISSED.' });
    }

    const patient = await findPatientByProfileId(req.user.id);
    const task = patient ? await selectOne('care_tasks', { id: taskId, patient_id: patient.id }) : null;

    if (!task) {
      return res.status(404).json({ error: 'Care task not found for your account.' });
    }

    const prevStatus = task.status;
    const now = new Date().toISOString();
    const patch = {
      status,
      completed_at: status === 'COMPLETED' ? now : null,
      completed_by: status === 'COMPLETED' ? req.user.id : null,
      updated_at: now,
      ...(typeof notes === 'string' ? { notes: notes.trim() } : {}),
    };

    const updatedTask = (await updateById('care_tasks', task.id, patch)) || { ...task, ...patch };

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'CARE_TASK_STATUS_UPDATED',
      entityType: 'care_task',
      entityId: task.id,
      previousValue: { status: prevStatus },
      newValue: { status },
      reason: notes || `Patient marked task as ${status}.`,
    });

    const allTasks = await selectRows('care_tasks', { filters: { patient_id: patient.id } });
    return res.json({
      task: updatedTask,
      adherence: computeAdherenceMetrics(allTasks),
    });
  } catch (err) {
    return next(err);
  }
}

export async function handoverTaskToCaregiver(req, res, next) {
  try {
    const { taskId } = req.params;
    const { target_caregiver_id, reason = 'Family caregiver shift handover' } = req.body || {};

    const patient = await findPatientByProfileId(req.user.id);
    const task = patient ? await selectOne('care_tasks', { id: taskId, patient_id: patient.id }) : null;
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    const targetCaregiver = await selectOne('caregiver_groups', {
      id: target_caregiver_id,
      patient_id: patient.id,
    });
    if (!targetCaregiver || targetCaregiver.status === 'REVOKED') {
      return res.status(400).json({ error: 'Target caregiver must be an authorized caregiver in your network.' });
    }

    const previousCaregiver = task.assigned_caregiver_id
      ? await selectOne('caregiver_groups', { id: task.assigned_caregiver_id })
      : null;

    const handoverEntry = {
      from_caregiver: previousCaregiver?.caregiver_name || 'Self / Unassigned',
      to_caregiver: targetCaregiver.caregiver_name,
      reason: String(reason).trim() || 'Caregiver handover',
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [handoverEntry, ...(task.handover_history || [])];
    const updatedTask =
      (await updateById('care_tasks', task.id, {
        assigned_caregiver_id: targetCaregiver.id,
        handover_history: nextHistory,
        updated_at: new Date().toISOString(),
      })) || { ...task, assigned_caregiver_id: targetCaregiver.id, handover_history: nextHistory };

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'CAREGIVER_TASK_HANDOVER',
      entityType: 'care_task',
      entityId: task.id,
      previousValue: { caregiver: handoverEntry.from_caregiver },
      newValue: { caregiver: handoverEntry.to_caregiver },
      reason: handoverEntry.reason,
    });

    return res.json({
      task: {
        ...updatedTask,
        assigned_caregiver_name: targetCaregiver.caregiver_name,
      },
      handoverEntry,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createCheckin(req, res, next) {
  try {
    const data = checkinSchema.parse(req.body);
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    const activePlan = await selectOne('recovery_plans', { patient_id: patient.id, status: 'ACTIVE' });
    const now = new Date().toISOString();
    const checkin = await insertRow(
      'patient_checkins',
      {
        id: uuidv4(),
        patient_id: patient.id,
        recovery_plan_id: activePlan?.id || null,
        checkin_date: now.slice(0, 10),
        mood_rating: data.mood_rating,
        pain_level: data.pain_level,
        energy_level: data.energy_level,
        symptom_notes: data.symptom_notes,
        created_at: now,
      },
      { prepend: true }
    );

    if (data.pain_level >= 7) {
      const assignments = await selectRows('doctor_patient_assignments', {
        filters: { patient_id: patient.id, status: 'ACTIVE' },
      });
      const doctorIds = assignments.map((a) => a.doctor_id);
      const doctors = doctorIds.length ? await selectRows('doctors', { inFilters: { id: doctorIds } }) : [];
      for (const doc of doctors) {
        await createNotificationRecord({
          userId: doc.profile_id,
          category: 'GENERAL',
          title: `High Pain Check-in Logged — ${req.user.full_name}`,
          message: `Patient reported pain level ${data.pain_level}/10. Notes: ${data.symptom_notes || 'None'}`,
          relatedEntityType: 'patient_checkin',
          relatedEntityId: checkin.id,
        });
      }
    }

    return res.status(201).json({ checkin });
  } catch (err) {
    return next(err);
  }
}

export async function createHealthMeasurement(req, res, next) {
  try {
    const data = measurementSchema.parse(req.body);
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    const measurement = await insertRow('health_measurements', {
      id: uuidv4(),
      patient_id: patient.id,
      metric_type: data.metric_type,
      value_primary: data.value_primary,
      value_secondary: data.value_secondary ?? null,
      unit: data.unit,
      recorded_at: new Date().toISOString(),
      recorded_by: req.user.id,
      notes: data.notes,
    });

    return res.status(201).json({ measurement });
  } catch (err) {
    return next(err);
  }
}

export async function inviteCaregiver(req, res, next) {
  try {
    const data = caregiverSchema.parse(req.body);
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    const caregiver = await insertRow('caregiver_groups', {
      id: uuidv4(),
      patient_id: patient.id,
      caregiver_user_id: null,
      caregiver_name: data.caregiver_name.trim(),
      caregiver_email: data.caregiver_email.toLowerCase().trim(),
      caregiver_phone: data.caregiver_phone || '',
      relationship: data.relationship.trim(),
      status: 'ACTIVE',
      invite_code: `CG-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      created_at: new Date().toISOString(),
    });

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'CAREGIVER_ADDED',
      entityType: 'caregiver_group',
      entityId: caregiver.id,
      newValue: { caregiver_name: caregiver.caregiver_name, relationship: caregiver.relationship },
      reason: 'Patient authorized a family caregiver for recovery task coordination.',
    });

    return res.status(201).json({ caregiver });
  } catch (err) {
    return next(err);
  }
}

export async function removeCaregiver(req, res, next) {
  try {
    const { caregiverId } = req.params;
    const patient = await findPatientByProfileId(req.user.id);
    const cg = patient ? await selectOne('caregiver_groups', { id: caregiverId, patient_id: patient.id }) : null;
    if (!cg) return res.status(404).json({ error: 'Caregiver not found.' });

    await updateById('caregiver_groups', cg.id, { status: 'REVOKED' });
    return res.json({ message: 'Caregiver access revoked.' });
  } catch (err) {
    return next(err);
  }
}

export async function askAiRecoveryAssistant(req, res, next) {
  try {
    const { question, language } = aiChatSchema.parse(req.body);
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) return res.status(404).json({ error: 'Patient profile not found.' });

    // STRICT AUTHORIZATION: Retrieve ONLY approved document chunks belonging to THIS patient
    const [rawChunks, approvedDocs, activePlan] = await Promise.all([
      selectRows('document_chunks', { filters: { patient_id: patient.id, is_approved: true } }),
      selectRows('medical_documents', {
        filters: { patient_id: patient.id, status: 'APPROVED', is_patient_visible: true },
      }),
      selectOne('recovery_plans', { patient_id: patient.id, status: 'ACTIVE' }),
    ]);

    const docTitleMap = new Map(approvedDocs.map((d) => [d.id, d.title]));
    const approvedChunks = rawChunks.map((c) => ({
      ...c,
      document_title: c.document_title || docTitleMap.get(c.document_id) || 'Approved Discharge Summary',
    }));

    const planSummary = activePlan
      ? `${activePlan.title} — ${activePlan.diagnosis_summary}`
      : 'No active doctor-approved recovery plan yet.';

    const response = await answerPatientRecoveryQuestion({
      question,
      language: language || req.user.preferred_language || 'en',
      approvedChunks,
      planSummary,
      escalationInstructions: activePlan?.escalation_instructions || '',
    });

    return res.json(response);
  } catch (err) {
    return next(err);
  }
}
