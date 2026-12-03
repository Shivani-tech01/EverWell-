import { v4 as uuidv4 } from 'uuid';
import {
  selectRows,
  selectOne,
  insertRow,
  insertRows,
  updateById,
  updateRows,
  recordAuditLogEntry,
  createNotificationRecord,
  computeAdherenceMetrics,
} from '../repositories/db.js';
import {
  findDoctorByProfileId,
  getAuthorizedDoctorAssignments,
} from '../services/authLookup.js';
import { savePrivateFile } from '../services/storageService.js';
import { extractDocumentText } from '../../../ai-service/document_processing/ocrExtractor.js';
import { chunkMedicalDocument } from '../../../ai-service/document_processing/chunker.js';
import { extractStructuredRecoveryDraft } from '../../../ai-service/extraction/structuredExtractor.js';
import { tryGenerateOllamaEmbedding } from '../../../ai-service/rag/embeddings.js';

export async function getDoctorDashboard(req, res, next) {
  try {
    const doctor = await findDoctorByProfileId(req.user.id);
    if (!doctor) return res.status(404).json({ error: 'Doctor profile not found.' });

    const [
      rawAffiliations,
      rawInvitations,
      assignments,
      doctorPlans,
      rawAppointments,
    ] = await Promise.all([
      selectRows('doctor_hospital_affiliations', { filters: { doctor_id: doctor.id } }),
      selectRows('doctor_invitations', { filters: { status: 'PENDING' } }),
      selectRows('doctor_patient_assignments', { filters: { doctor_id: doctor.id, status: 'ACTIVE' } }),
      selectRows('recovery_plans', {
        filters: { doctor_id: doctor.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('appointments', {
        filters: { doctor_id: doctor.id },
        orderBy: 'scheduled_at',
        ascending: true,
      }),
    ]);

    const pendingInvitationsRaw = rawInvitations.filter(
      (inv) =>
        inv.doctor_email.toLowerCase() === req.user.email.toLowerCase() &&
        new Date(inv.expires_at) > new Date()
    );

    const hospitalIds = [
      ...new Set([
        ...rawAffiliations.map((a) => a.hospital_id),
        ...pendingInvitationsRaw.map((i) => i.hospital_id),
        ...assignments.map((a) => a.hospital_id),
        ...rawAppointments.map((a) => a.hospital_id),
      ].filter(Boolean)),
    ];

    const patientIds = [
      ...new Set([
        ...assignments.map((a) => a.patient_id),
        ...doctorPlans.map((p) => p.patient_id),
        ...rawAppointments.map((a) => a.patient_id),
      ].filter(Boolean)),
    ];

    const draftPlanIds = doctorPlans.filter((p) => p.status === 'DRAFT').map((p) => p.id);

    const [hospitals, patients, checkins, tasks, draftPrescriptions] = await Promise.all([
      hospitalIds.length ? selectRows('hospitals', { inFilters: { id: hospitalIds } }) : [],
      patientIds.length ? selectRows('patients', { inFilters: { id: patientIds } }) : [],
      patientIds.length
        ? selectRows('patient_checkins', {
            inFilters: { patient_id: patientIds },
            orderBy: 'created_at',
            ascending: false,
          })
        : [],
      patientIds.length ? selectRows('care_tasks', { inFilters: { patient_id: patientIds } }) : [],
      draftPlanIds.length
        ? selectRows('prescriptions', { inFilters: { recovery_plan_id: draftPlanIds } })
        : [],
    ]);

    const profileIds = [...new Set(patients.map((p) => p.profile_id).filter(Boolean))];
    const profiles = profileIds.length
      ? await selectRows('profiles', { inFilters: { id: profileIds } })
      : [];

    const hospitalMap = new Map(hospitals.map((h) => [h.id, h]));
    const patientMap = new Map(patients.map((p) => [p.id, p]));
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const affiliations = rawAffiliations.map((a) => {
      const hosp = hospitalMap.get(a.hospital_id);
      return {
        ...a,
        hospital_name: hosp?.name || 'Unknown Hospital',
        hospital_city: hosp?.city || '',
        hospital_verification_status: hosp?.verification_status || 'PENDING',
      };
    });

    const pendingInvitations = pendingInvitationsRaw.map((inv) => ({
      ...inv,
      hospital_name: hospitalMap.get(inv.hospital_id)?.name || 'Hospital',
    }));

    const assignedPatients = assignments.map((a) => {
      const patient = patientMap.get(a.patient_id);
      const profile = patient ? profileMap.get(patient.profile_id) : null;
      const hospital = hospitalMap.get(a.hospital_id);
      const plans = doctorPlans.filter((rp) => rp.patient_id === a.patient_id);
      const latestCheckin = checkins.find((c) => c.patient_id === a.patient_id) || null;
      const patientTasks = tasks.filter((t) => t.patient_id === a.patient_id);

      return {
        assignment_id: a.id,
        patient_id: a.patient_id,
        hospital_id: a.hospital_id,
        hospital_name: hospital?.name || 'Hospital',
        care_role: a.care_role,
        full_name: profile?.full_name || 'Patient',
        email: profile?.email || '',
        phone: profile?.phone || '',
        preferred_language: profile?.preferred_language || 'en',
        blood_group: patient?.blood_group || '',
        allergies: patient?.allergies || [],
        chronic_conditions: patient?.chronic_conditions || [],
        latest_plan: plans[0] || null,
        draft_count: plans.filter((p) => p.status === 'DRAFT').length,
        latest_checkin: latestCheckin,
        adherence: computeAdherenceMetrics(patientTasks),
      };
    });

    const pendingDraftPlans = doctorPlans
      .filter((rp) => rp.status === 'DRAFT')
      .map((rp) => {
        const patient = patientMap.get(rp.patient_id);
        const pProfile = patient ? profileMap.get(patient.profile_id) : null;
        return {
          ...rp,
          patient_name: pProfile?.full_name || 'Patient',
          prescriptions: draftPrescriptions.filter((rx) => rx.recovery_plan_id === rp.id),
        };
      });

    const appointments = rawAppointments.map((apt) => {
      const patient = patientMap.get(apt.patient_id);
      const pProfile = patient ? profileMap.get(patient.profile_id) : null;
      return {
        ...apt,
        patient_name: pProfile?.full_name || 'Patient',
        hospital_name: hospitalMap.get(apt.hospital_id)?.name || '',
      };
    });

    return res.json({
      doctor,
      affiliations,
      pendingInvitations,
      assignedPatients,
      pendingDraftPlans,
      appointments,
    });
  } catch (err) {
    return next(err);
  }
}

export async function acceptDoctorInvitation(req, res, next) {
  try {
    const { token } = req.body || {};
    if (!token || !String(token).trim()) {
      return res.status(400).json({ error: 'Invitation token is required.' });
    }

    const doctor = await findDoctorByProfileId(req.user.id);
    if (!doctor) return res.status(404).json({ error: 'Doctor profile not found.' });

    const normalizedToken = String(token).trim().toUpperCase();
    const invitation = await selectOne('doctor_invitations', { token: normalizedToken });
    if (!invitation) {
      return res.status(404).json({ error: 'Invalid invitation token.' });
    }
    if (invitation.accepted_by_doctor_id && invitation.accepted_by_doctor_id !== doctor.id) {
      return res.status(403).json({ error: 'This activation token belongs to a different doctor account.' });
    }
    if (invitation.status !== 'PENDING') {
      return res.status(400).json({ error: `Invitation is already ${invitation.status}.` });
    }
    if (new Date(invitation.expires_at) < new Date()) {
      await updateById('doctor_invitations', invitation.id, { status: 'EXPIRED' });
      return res.status(400).json({ error: 'This invitation token has expired.' });
    }

    const hospital = await selectOne('hospitals', { id: invitation.hospital_id });
    if (!hospital || hospital.verification_status !== 'VERIFIED') {
      return res.status(403).json({ error: 'Only verified hospitals can complete doctor affiliations.' });
    }

    await updateById('doctor_invitations', invitation.id, {
      status: 'ACCEPTED',
      accepted_by_doctor_id: doctor.id,
    });

    let affiliation = await selectOne('doctor_hospital_affiliations', {
      doctor_id: doctor.id,
      hospital_id: hospital.id,
    });

    if (affiliation) {
      affiliation =
        (await updateById('doctor_hospital_affiliations', affiliation.id, {
          status: 'PENDING_CONFIRMATION',
          department: invitation.department,
          updated_at: new Date().toISOString(),
        })) || { ...affiliation, status: 'PENDING_CONFIRMATION', department: invitation.department };
    } else {
      affiliation = await insertRow('doctor_hospital_affiliations', {
        id: uuidv4(),
        doctor_id: doctor.id,
        hospital_id: hospital.id,
        department: invitation.department,
        status: 'PENDING_CONFIRMATION',
        approved_by: null,
        approved_at: null,
        created_at: new Date().toISOString(),
      });
    }

    await createNotificationRecord({
      userId: hospital.admin_user_id,
      category: 'APPROVAL',
      title: `Doctor Accepted Affiliation Invite: ${req.user.full_name}`,
      message: `${req.user.full_name} accepted invite for ${invitation.department}. Confirm affiliation in your Hospital Portal.`,
      relatedEntityType: 'doctor_hospital_affiliation',
      relatedEntityId: affiliation.id,
    });

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'DOCTOR_INVITATION_ACCEPTED',
      entityType: 'doctor_hospital_affiliation',
      entityId: affiliation.id,
      newValue: { hospital_id: hospital.id, status: 'PENDING_CONFIRMATION' },
      reason: 'Doctor accepted expiring hospital invitation token.',
    });

    return res.json({
      affiliation,
      hospital_name: hospital.name,
      message: `Invitation accepted! Waiting for ${hospital.name} to confirm your affiliation.`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getAssignedPatientDetail(req, res, next) {
  try {
    const { patientId } = req.params;
    const doctor = req.doctor || (await findDoctorByProfileId(req.user.id));
    const authorizedAssignments =
      req.authorizedAssignments || (doctor ? await getAuthorizedDoctorAssignments(doctor.id, patientId) : []);
    const authorizedHospitalIds =
      req.authorizedHospitalIds || new Set(authorizedAssignments.map((a) => a.hospital_id));

    if (!doctor || authorizedAssignments.length === 0) {
      return res.status(403).json({
        error:
          'Access denied. You require an active patient assignment through an active affiliation at a verified hospital.',
      });
    }

    const assignment = authorizedAssignments[0];
    const hospitalIdList = [...authorizedHospitalIds];

    const [
      patient,
      hospital,
      documents,
      rawPlans,
      tasks,
      caregivers,
      checkins,
      measurements,
      appointments,
    ] = await Promise.all([
      selectOne('patients', { id: patientId }),
      selectOne('hospitals', { id: assignment.hospital_id }),
      selectRows('medical_documents', {
        filters: { patient_id: patientId },
        inFilters: { hospital_id: hospitalIdList },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('recovery_plans', {
        filters: { patient_id: patientId },
        inFilters: { hospital_id: hospitalIdList },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('care_tasks', { filters: { patient_id: patientId } }),
      selectRows('caregiver_groups', { filters: { patient_id: patientId } }),
      selectRows('patient_checkins', {
        filters: { patient_id: patientId },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('health_measurements', {
        filters: { patient_id: patientId },
        orderBy: 'recorded_at',
        ascending: true,
      }),
      selectRows('appointments', { filters: { patient_id: patientId } }),
    ]);

    const profile = patient ? await selectOne('profiles', { id: patient.profile_id }) : null;
    const planIds = rawPlans.map((p) => p.id);

    const [prescriptions, versions] = await Promise.all([
      planIds.length ? selectRows('prescriptions', { inFilters: { recovery_plan_id: planIds } }) : [],
      planIds.length
        ? selectRows('recovery_plan_versions', {
            inFilters: { recovery_plan_id: planIds },
            orderBy: 'version_number',
            ascending: false,
          })
        : [],
    ]);

    const recoveryPlans = rawPlans.map((rp) => ({
      ...rp,
      prescriptions: prescriptions.filter((rx) => rx.recovery_plan_id === rp.id),
      versions: versions.filter((v) => v.recovery_plan_id === rp.id),
    }));

    return res.json({
      patient: {
        ...patient,
        full_name: profile?.full_name || 'Patient',
        email: profile?.email || '',
        phone: profile?.phone || '',
        preferred_language: profile?.preferred_language || 'en',
      },
      assignment,
      hospital: hospital || null,
      documents,
      recoveryPlans,
      tasks,
      caregivers: caregivers.filter((c) => c.status !== 'REVOKED'),
      checkins,
      measurements,
      appointments,
      adherence: computeAdherenceMetrics(tasks),
    });
  } catch (err) {
    return next(err);
  }
}

export async function uploadDischargeAndExtractDraft(req, res, next) {
  try {
    const { patientId } = req.params;
    const doctor = req.doctor || (await findDoctorByProfileId(req.user.id));
    const authorizedAssignments =
      req.authorizedAssignments || (doctor ? await getAuthorizedDoctorAssignments(doctor.id, patientId) : []);

    if (!doctor || authorizedAssignments.length === 0) {
      return res.status(403).json({
        error:
          'Access denied. You require an active patient assignment through an active affiliation at a verified hospital.',
      });
    }

    const assignment = authorizedAssignments[0];
    const title = (req.body.title || req.file?.originalname || 'Discharge Summary').trim();
    const fileName = req.file?.originalname || `${title.replace(/\s+/g, '_')}.txt`;
    const mimeType = req.file?.mimetype || 'text/plain';
    let buffer = req.file?.buffer;

    if (!buffer && req.body.pasted_text) {
      buffer = Buffer.from(String(req.body.pasted_text), 'utf8');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Upload a discharge PDF/image/text file or paste discharge summary text.' });
    }

    const saved = await savePrivateFile({
      buffer,
      originalName: fileName,
      mimeType,
      bucketType: 'medical',
      folder: patientId,
    });

    const extracted = await extractDocumentText({ buffer, mimeType, fileName });
    const documentId = uuidv4();

    const patient = await selectOne('patients', { id: patientId });
    const patientContext = patient
      ? `Allergies: ${(patient.allergies || []).join(', ') || 'None'}; Conditions: ${(patient.chronic_conditions || []).join(', ') || 'None'}`
      : '';

    const structured = await extractStructuredRecoveryDraft({
      text: extracted.text || '',
      documentTitle: title,
      patientContext,
    });

    const now = new Date().toISOString();
    const medDoc = await insertRow(
      'medical_documents',
      {
        id: documentId,
        patient_id: patientId,
        hospital_id: assignment.hospital_id,
        uploaded_by_doctor_id: doctor.id,
        title,
        document_type: 'DISCHARGE_SUMMARY',
        file_name: fileName,
        mime_type: mimeType,
        storage_path: saved.storagePath,
        extracted_text: extracted.text,
        extraction_method: extracted.method,
        ai_provider: structured.aiProvider,
        ocr_confidence: extracted.confidence ?? null,
        structured_draft_json: structured.draft,
        status: 'EXTRACTED',
        is_patient_visible: false, // STRICTLY hidden until doctor explicitly approves
        created_at: now,
      },
      { prepend: true }
    );

    // Chunk document for RAG (strictly unapproved until explicit doctor approval)
    const rawChunks = chunkMedicalDocument(extracted.text || '', { documentId, patientId });
    const chunkRows = [];
    for (const ch of rawChunks) {
      const emb = await tryGenerateOllamaEmbedding(ch.content);
      chunkRows.push({
        id: uuidv4(),
        ...ch,
        document_title: title,
        embedding_json: emb,
        is_approved: false,
        created_at: now,
      });
    }
    if (chunkRows.length > 0) {
      await insertRows('document_chunks', chunkRows);
    }

    const draft = structured.draft;
    const planId = uuidv4();
    const draftPlan = await insertRow(
      'recovery_plans',
      {
        id: planId,
        patient_id: patientId,
        doctor_id: doctor.id,
        hospital_id: assignment.hospital_id,
        source_document_id: documentId,
        title: draft.title || `${title} — Recovery Plan Draft`,
        diagnosis_summary: draft.diagnosis_summary || '',
        discharge_date: draft.discharge_date || now.slice(0, 10),
        recovery_duration_days: Number(draft.recovery_duration_days || 30),
        dietary_instructions: Array.isArray(draft.dietary_instructions) ? draft.dietary_instructions : [],
        activity_restrictions: Array.isArray(draft.activity_restrictions) ? draft.activity_restrictions : [],
        warning_signs: Array.isArray(draft.warning_signs) ? draft.warning_signs : [],
        escalation_instructions:
          draft.escalation_instructions ||
          'Contact your assigned doctor or visit emergency care immediately if any warning signs appear.',
        timeline_milestones: Array.isArray(draft.timeline_milestones) ? draft.timeline_milestones : [],
        current_version: 1,
        status: 'DRAFT',
        approved_by_doctor_id: null,
        approved_at: null,
        created_at: now,
      },
      { prepend: true }
    );

    const draftPrescriptions = await insertRows(
      'prescriptions',
      (draft.medications || []).map((med) => ({
        id: uuidv4(),
        recovery_plan_id: planId,
        patient_id: patientId,
        doctor_id: doctor.id,
        medicine_name: med.medicine_name || 'Unnamed Medicine',
        dosage: med.dosage || 'Verify dosage',
        frequency: med.frequency || 'Once daily',
        timing_slots: Array.isArray(med.timing_slots) && med.timing_slots.length ? med.timing_slots : ['08:00 AM'],
        food_relation: med.food_relation || 'After food',
        duration_days: Number(med.duration_days || 14),
        instructions: med.instructions || '',
        current_version: 1,
        status: 'DRAFT',
        created_at: now,
      }))
    );

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'DISCHARGE_DOCUMENT_EXTRACTED_TO_DRAFT',
      entityType: 'recovery_plan',
      entityId: planId,
      newValue: {
        document_id: documentId,
        extraction_method: extracted.method,
        ai_provider: structured.aiProvider,
        medications_extracted: draftPrescriptions.length,
        status: 'DRAFT',
      },
      reason: 'Discharge document processed into unapproved draft for physician review.',
    });

    return res.status(201).json({
      document: medDoc,
      draftPlan: { ...draftPlan, prescriptions: draftPrescriptions },
      extractionMeta: {
        method: extracted.method,
        confidence: extracted.confidence,
        warning: extracted.warning || null,
        aiProvider: structured.aiProvider,
        aiModel: structured.aiModel,
        notice: structured.notice,
        chunksCreated: rawChunks.length,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateRecoveryPlan(req, res, next) {
  try {
    const { planId } = req.params;
    const doctor = await findDoctorByProfileId(req.user.id);
    const plan = await selectOne('recovery_plans', { id: planId });

    if (!plan) return res.status(404).json({ error: 'Recovery plan not found.' });
    if (!doctor || plan.doctor_id !== doctor.id) {
      return res.status(403).json({ error: 'Only the assigned treating doctor can edit this recovery plan.' });
    }

    // Also verify doctor still holds active authorized assignment at the plan's hospital
    const authorized = await getAuthorizedDoctorAssignments(doctor.id, plan.patient_id);
    if (!authorized.some((a) => a.hospital_id === plan.hospital_id)) {
      return res.status(403).json({
        error: 'Active hospital affiliation and patient assignment are required to edit this recovery plan.',
      });
    }

    const prevSnapshot = {
      title: plan.title,
      diagnosis_summary: plan.diagnosis_summary,
      dietary_instructions: plan.dietary_instructions,
      activity_restrictions: plan.activity_restrictions,
      warning_signs: plan.warning_signs,
      escalation_instructions: plan.escalation_instructions,
      version: plan.current_version,
    };

    const nextVersion = plan.current_version + 1;
    const now = new Date().toISOString();
    const patch = {
      current_version: nextVersion,
      updated_at: now,
    };

    const fields = [
      'title',
      'diagnosis_summary',
      'recovery_duration_days',
      'dietary_instructions',
      'activity_restrictions',
      'warning_signs',
      'escalation_instructions',
      'timeline_milestones',
    ];
    for (const key of fields) {
      if (req.body[key] !== undefined) {
        patch[key] = req.body[key];
      }
    }

    const updatedPlan = (await updateById('recovery_plans', plan.id, patch)) || { ...plan, ...patch };

    if (Array.isArray(req.body.prescriptions)) {
      const currentPrescriptions = await selectRows('prescriptions', {
        filters: { recovery_plan_id: plan.id },
      });
      const existingIds = new Set(req.body.prescriptions.map((r) => r.id).filter(Boolean));

      for (const rx of currentPrescriptions) {
        if (!existingIds.has(rx.id) && rx.status !== 'DISCONTINUED') {
          await updateById('prescriptions', rx.id, { status: 'DISCONTINUED', updated_at: now });
        }
      }

      for (const incoming of req.body.prescriptions) {
        const existing = incoming.id ? currentPrescriptions.find((r) => r.id === incoming.id) : null;
        if (existing) {
          const rxNextVersion = existing.current_version + 1;
          const rxPatch = {
            medicine_name: incoming.medicine_name || existing.medicine_name,
            dosage: incoming.dosage || existing.dosage,
            frequency: incoming.frequency || existing.frequency,
            timing_slots: Array.isArray(incoming.timing_slots)
              ? incoming.timing_slots
              : existing.timing_slots,
            food_relation: incoming.food_relation || existing.food_relation,
            duration_days: Number(incoming.duration_days || existing.duration_days),
            instructions: incoming.instructions ?? existing.instructions,
            current_version: rxNextVersion,
            updated_at: now,
          };
          await updateById('prescriptions', existing.id, rxPatch);
          await insertRow(
            'prescription_versions',
            {
              id: uuidv4(),
              prescription_id: existing.id,
              version_number: rxNextVersion,
              snapshot_json: {
                medicine_name: rxPatch.medicine_name,
                dosage: rxPatch.dosage,
                frequency: rxPatch.frequency,
                timing_slots: rxPatch.timing_slots,
              },
              change_reason: req.body.change_reason || 'Doctor updated medication schedule.',
              changed_by: req.user.id,
              created_at: now,
            },
            { prepend: true }
          );
          await recordAuditLogEntry({
            actorUserId: req.user.id,
            actorRole: req.user.role,
            action: 'PRESCRIPTION_UPDATED',
            entityType: 'prescription',
            entityId: existing.id,
            previousValue: { dosage: existing.dosage, frequency: existing.frequency },
            newValue: { dosage: rxPatch.dosage, frequency: rxPatch.frequency },
            reason: req.body.change_reason || 'Doctor updated prescription.',
          });
        } else {
          await insertRow('prescriptions', {
            id: uuidv4(),
            recovery_plan_id: plan.id,
            patient_id: plan.patient_id,
            doctor_id: doctor.id,
            medicine_name: incoming.medicine_name || 'New Medicine',
            dosage: incoming.dosage || 'As directed',
            frequency: incoming.frequency || 'Once daily',
            timing_slots:
              Array.isArray(incoming.timing_slots) && incoming.timing_slots.length
                ? incoming.timing_slots
                : ['08:00 AM'],
            food_relation: incoming.food_relation || 'After food',
            duration_days: Number(incoming.duration_days || 14),
            instructions: incoming.instructions || '',
            current_version: 1,
            status: updatedPlan.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT',
            created_at: now,
          });
        }
      }
    }

    await insertRow(
      'recovery_plan_versions',
      {
        id: uuidv4(),
        recovery_plan_id: plan.id,
        version_number: nextVersion,
        snapshot_json: {
          title: updatedPlan.title,
          diagnosis_summary: updatedPlan.diagnosis_summary,
          status: updatedPlan.status,
        },
        change_reason: req.body.change_reason || 'Doctor edited recovery plan details.',
        changed_by: req.user.id,
        created_at: now,
      },
      { prepend: true }
    );

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'RECOVERY_PLAN_EDITED',
      entityType: 'recovery_plan',
      entityId: plan.id,
      previousValue: prevSnapshot,
      newValue: { title: updatedPlan.title, version: nextVersion, status: updatedPlan.status },
      reason: req.body.change_reason || 'Doctor revised recovery plan.',
    });

    const latestPrescriptions = (
      await selectRows('prescriptions', { filters: { recovery_plan_id: plan.id } })
    ).filter((r) => r.status !== 'DISCONTINUED');

    return res.json({
      plan: {
        ...updatedPlan,
        prescriptions: latestPrescriptions,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function approveRecoveryPlan(req, res, next) {
  try {
    const { planId } = req.params;
    const {
      approval_notes = 'Doctor reviewed extracted discharge instructions and approved for patient activation.',
    } = req.body || {};

    const doctor = await findDoctorByProfileId(req.user.id);
    const plan = await selectOne('recovery_plans', { id: planId });

    if (!plan) return res.status(404).json({ error: 'Recovery plan not found.' });
    if (!doctor || plan.doctor_id !== doctor.id) {
      return res.status(403).json({ error: 'Only the assigned doctor can approve this recovery plan.' });
    }

    const authorized = await getAuthorizedDoctorAssignments(doctor.id, plan.patient_id);
    if (!authorized.some((a) => a.hospital_id === plan.hospital_id)) {
      return res.status(403).json({
        error: 'Active hospital affiliation and verified hospital status are required to approve recovery plans.',
      });
    }

    const prevStatus = plan.status;
    const now = new Date().toISOString();
    // Increment version so recovery_plan_versions (UNIQUE(recovery_plan_id, version_number)) never collides
    const approvedVersion = plan.current_version + 1;

    const updatedPlan =
      (await updateById('recovery_plans', plan.id, {
        status: 'ACTIVE',
        current_version: approvedVersion,
        approved_by_doctor_id: doctor.id,
        approved_at: now,
        updated_at: now,
      })) || { ...plan, status: 'ACTIVE', current_version: approvedVersion, approved_at: now };

    const allPlanRx = await selectRows('prescriptions', { filters: { recovery_plan_id: plan.id } });
    const planPrescriptions = [];
    for (const rx of allPlanRx) {
      if (rx.status !== 'DISCONTINUED') {
        const activeRx = (await updateById('prescriptions', rx.id, { status: 'ACTIVE', updated_at: now })) || {
          ...rx,
          status: 'ACTIVE',
        };
        planPrescriptions.push(activeRx);
      }
    }

    // Explicitly approve source discharge document and its RAG chunks for patient access
    if (plan.source_document_id) {
      await updateById('medical_documents', plan.source_document_id, {
        status: 'APPROVED',
        is_patient_visible: true,
        updated_at: now,
      });
      await updateRows('document_chunks', { document_id: plan.source_document_id }, { is_approved: true });
    }

    // Generate today's care tasks from approved prescriptions if none exist yet for this plan
    const existingPlanTasks = await selectRows('care_tasks', { filters: { recovery_plan_id: plan.id } });
    if (existingPlanTasks.length === 0) {
      const today = now.slice(0, 10);
      const primaryCaregiver = await selectOne('caregiver_groups', {
        patient_id: plan.patient_id,
        status: 'ACTIVE',
      });
      const newTasks = [];

      for (const rx of planPrescriptions) {
        const slots = rx.timing_slots?.length ? rx.timing_slots : ['08:30 AM'];
        for (const slot of slots) {
          newTasks.push({
            id: uuidv4(),
            recovery_plan_id: plan.id,
            patient_id: plan.patient_id,
            prescription_id: rx.id,
            title: `${rx.medicine_name} ${rx.dosage}`,
            description: `${rx.frequency} — ${rx.food_relation}. ${rx.instructions || ''}`.trim(),
            category: 'MEDICATION',
            scheduled_date: today,
            scheduled_time: slot,
            status: 'PENDING',
            completed_at: null,
            completed_by: null,
            assigned_caregiver_id: primaryCaregiver?.id || null,
            handover_history: [],
            notes: '',
            created_at: now,
          });
        }
      }

      if (updatedPlan.activity_restrictions?.length > 0) {
        newTasks.push({
          id: uuidv4(),
          recovery_plan_id: plan.id,
          patient_id: plan.patient_id,
          prescription_id: null,
          title: 'Daily Recovery Activity Check',
          description: updatedPlan.activity_restrictions[0],
          category: 'EXERCISE',
          scheduled_date: today,
          scheduled_time: '05:00 PM',
          status: 'PENDING',
          completed_at: null,
          completed_by: null,
          assigned_caregiver_id: primaryCaregiver?.id || null,
          handover_history: [],
          notes: '',
          created_at: now,
        });
      }

      if (newTasks.length > 0) {
        await insertRows('care_tasks', newTasks);
      }
    }

    await insertRow(
      'recovery_plan_versions',
      {
        id: uuidv4(),
        recovery_plan_id: plan.id,
        version_number: approvedVersion,
        snapshot_json: { status: 'ACTIVE', title: updatedPlan.title, approved_at: now },
        change_reason: approval_notes,
        changed_by: req.user.id,
        created_at: now,
      },
      { prepend: true }
    );

    const patient = await selectOne('patients', { id: plan.patient_id });
    if (patient) {
      await createNotificationRecord({
        userId: patient.profile_id,
        category: 'APPROVAL',
        title: `Your Recovery Plan Is Approved: ${updatedPlan.title}`,
        message: `${req.user.full_name} reviewed and approved your discharge recovery plan. Your medication schedule and AI Recovery Assistant are now active.`,
        relatedEntityType: 'recovery_plan',
        relatedEntityId: plan.id,
      });
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'RECOVERY_PLAN_APPROVED',
      entityType: 'recovery_plan',
      entityId: plan.id,
      previousValue: { status: prevStatus },
      newValue: { status: 'ACTIVE', version: approvedVersion },
      reason: approval_notes,
    });

    return res.json({
      plan: updatedPlan,
      prescriptions: planPrescriptions,
      message: 'Recovery plan approved and activated for the patient.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function createDoctorAppointment(req, res, next) {
  try {
    const { patientId } = req.params;
    const doctor = req.doctor || (await findDoctorByProfileId(req.user.id));
    const authorizedAssignments =
      req.authorizedAssignments || (doctor ? await getAuthorizedDoctorAssignments(doctor.id, patientId) : []);

    if (!doctor || authorizedAssignments.length === 0) {
      return res.status(403).json({
        error: 'Access denied. Patient is not assigned to you under an active verified hospital affiliation.',
      });
    }

    const assignment = authorizedAssignments[0];
    const {
      title,
      appointment_type = 'In-Person Follow-up',
      scheduled_at,
      location_or_link = '',
      preparation_notes = '',
    } = req.body || {};

    if (!title || !scheduled_at) {
      return res.status(400).json({ error: 'Appointment title and scheduled date/time are required.' });
    }

    const activePlan = await selectOne('recovery_plans', { patient_id: patientId, status: 'ACTIVE' });

    const apt = await insertRow(
      'appointments',
      {
        id: uuidv4(),
        patient_id: patientId,
        doctor_id: doctor.id,
        hospital_id: assignment.hospital_id,
        recovery_plan_id: activePlan?.id || null,
        title: title.trim(),
        appointment_type,
        scheduled_at,
        location_or_link: location_or_link.trim() || 'Hospital Outpatient Department',
        preparation_notes: preparation_notes.trim(),
        status: 'SCHEDULED',
        created_at: new Date().toISOString(),
      },
      { prepend: true }
    );

    const patient = await selectOne('patients', { id: patientId });
    if (patient) {
      await createNotificationRecord({
        userId: patient.profile_id,
        category: 'APPOINTMENT',
        title: `New Follow-up Scheduled: ${apt.title}`,
        message: `Scheduled by ${req.user.full_name} for ${new Date(apt.scheduled_at).toLocaleString()}.`,
        relatedEntityType: 'appointment',
        relatedEntityId: apt.id,
      });
    }

    return res.status(201).json({ appointment: apt });
  } catch (err) {
    return next(err);
  }
}

export async function updateDoctorAppointment(req, res, next) {
  try {
    const { appointmentId } = req.params;
    const doctor = await findDoctorByProfileId(req.user.id);
    if (!doctor) return res.status(404).json({ error: 'Doctor profile not found.' });

    const appointment = await selectOne('appointments', { id: appointmentId, doctor_id: doctor.id });
    if (!appointment) return res.status(404).json({ error: 'Appointment not found.' });

    const authorizedAssignments = await getAuthorizedDoctorAssignments(doctor.id, appointment.patient_id);
    const hasHospitalAuth = authorizedAssignments.some((a) => a.hospital_id === appointment.hospital_id);
    if (!hasHospitalAuth) {
      return res.status(403).json({
        error: 'Access denied. You do not hold an active verified affiliation and assignment for this patient.',
      });
    }

    const allowedStatuses = new Set(['SCHEDULED', 'COMPLETED', 'CANCELLED']);
    const patch = {};

    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).toUpperCase().trim();
      if (!allowedStatuses.has(nextStatus)) {
        return res.status(400).json({ error: 'Invalid appointment status.' });
      }
      patch.status = nextStatus;
    }
    if (typeof req.body?.scheduled_at === 'string' && req.body.scheduled_at.trim()) {
      patch.scheduled_at = req.body.scheduled_at.trim();
    }
    if (typeof req.body?.location_or_link === 'string') {
      patch.location_or_link = req.body.location_or_link.trim();
    }
    if (typeof req.body?.preparation_notes === 'string') {
      patch.preparation_notes = req.body.preparation_notes.trim();
    }

    if (Object.keys(patch).length === 0) {
      return res.status(400).json({ error: 'No valid appointment fields provided to update.' });
    }

    const updated = await updateById('appointments', appointment.id, patch);

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'APPOINTMENT_UPDATED',
      entityType: 'appointment',
      entityId: appointment.id,
      previousValue: { status: appointment.status, scheduled_at: appointment.scheduled_at },
      newValue: patch,
      reason: 'Treating doctor updated follow-up appointment status or schedule.',
    });

    if (patch.status && patch.status !== appointment.status) {
      const patient = await selectOne('patients', { id: appointment.patient_id });
      if (patient) {
        await createNotificationRecord({
          userId: patient.profile_id,
          category: 'APPOINTMENT',
          title: `Follow-up ${patch.status.toLowerCase()}: ${appointment.title}`,
          message: `${req.user.full_name} updated your appointment status to ${patch.status}.`,
          relatedEntityType: 'appointment',
          relatedEntityId: appointment.id,
        });
      }
    }

    return res.json({ appointment: updated || { ...appointment, ...patch } });
  } catch (err) {
    return next(err);
  }
}
