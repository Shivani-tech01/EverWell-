import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import {
  isLiveSupabaseDb,
  selectRows,
  selectOne,
  insertRow,
  updateById,
  updateRows,
  deleteRows,
  recordAuditLogEntry,
  createNotificationRecord,
} from '../repositories/db.js';
import { findHospitalByAdminUserId } from '../services/authLookup.js';
import { savePrivateFile } from '../services/storageService.js';
import {
  doctorInviteSchema,
  patientInviteSchema,
  hospitalCreateDoctorSchema,
  hospitalCreatePatientSchema,
} from '../validators/schemas.js';
import { getInitials } from './authController.js';
import { extractDocumentText } from '../../../ai-service/document_processing/ocrExtractor.js';
import { requestHospitalEmailOtp, verifyHospitalEmailOtp } from '../services/hospitalOtpService.js';

function assertOwnHospitalScope(req, body = {}) {
  const requestedHospitalId = body?.hospital_id;
  if (requestedHospitalId && String(requestedHospitalId) !== req.hospital.id) {
    return 'Access denied. You may only register and manage users for your own hospital.';
  }
  return null;
}

export async function getHospitalDashboard(req, res, next) {
  try {
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) {
      return res.status(404).json({ error: 'Hospital record not found for this administrator.' });
    }

    const [
      documents,
      verificationHistory,
      rawAffiliations,
      doctorInvitations,
      rawPatientInvitations,
      links,
      assignments,
      plans,
    ] = await Promise.all([
      selectRows('hospital_documents', {
        filters: { hospital_id: hospital.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('hospital_verification_history', {
        filters: { hospital_id: hospital.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('doctor_hospital_affiliations', { filters: { hospital_id: hospital.id } }),
      selectRows('doctor_invitations', {
        filters: { hospital_id: hospital.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('patient_invitations', {
        filters: { hospital_id: hospital.id },
        orderBy: 'created_at',
        ascending: false,
      }),
      selectRows('patient_hospital_links', { filters: { hospital_id: hospital.id } }),
      selectRows('doctor_patient_assignments', { filters: { hospital_id: hospital.id, status: 'ACTIVE' } }),
      selectRows('recovery_plans', { filters: { hospital_id: hospital.id } }),
    ]);

    const doctorIds = [
      ...new Set([
        ...rawAffiliations.map((a) => a.doctor_id),
        ...rawPatientInvitations.map((i) => i.doctor_id),
        ...assignments.map((a) => a.doctor_id),
      ].filter(Boolean)),
    ];
    const patientIds = [...new Set(links.map((l) => l.patient_id).filter(Boolean))];

    const [doctors, patients] = await Promise.all([
      doctorIds.length ? selectRows('doctors', { inFilters: { id: doctorIds } }) : [],
      patientIds.length ? selectRows('patients', { inFilters: { id: patientIds } }) : [],
    ]);

    const profileIds = [
      ...new Set([
        ...doctors.map((d) => d.profile_id),
        ...patients.map((p) => p.profile_id),
      ].filter(Boolean)),
    ];
    const profiles = profileIds.length
      ? await selectRows('profiles', { inFilters: { id: profileIds } })
      : [];

    const doctorMap = new Map(doctors.map((d) => [d.id, d]));
    const patientMap = new Map(patients.map((p) => [p.id, p]));
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const affiliations = rawAffiliations.map((a) => {
      const doctor = doctorMap.get(a.doctor_id);
      const profile = doctor ? profileMap.get(doctor.profile_id) : null;
      return {
        ...a,
        doctor_name: profile?.full_name || 'Unknown Doctor',
        doctor_email: profile?.email || '',
        specialization: doctor?.specialization || '',
        medical_registration_number: doctor?.medical_registration_number || '',
        account_status: profile?.is_active === false ? 'PENDING_ACTIVATION' : 'ACTIVE',
      };
    });

    const patientInvitations = rawPatientInvitations.map((inv) => {
      const doc = doctorMap.get(inv.doctor_id);
      const docProfile = doc ? profileMap.get(doc.profile_id) : null;
      return {
        ...inv,
        doctor_name: docProfile?.full_name || 'Unassigned',
      };
    });

    // Privacy-scoped discharge coordination overview (no clinical notes or prescription dosages)
    const recoveryCases = links.map((link) => {
      const patient = patientMap.get(link.patient_id);
      const pProfile = patient ? profileMap.get(patient.profile_id) : null;
      const assignment = assignments.find((a) => a.patient_id === link.patient_id);
      const doc = assignment ? doctorMap.get(assignment.doctor_id) : null;
      const dProfile = doc ? profileMap.get(doc.profile_id) : null;
      const plan = plans.find((rp) => rp.patient_id === link.patient_id);

      return {
        link_id: link.id,
        patient_id: link.patient_id,
        patient_name: pProfile?.full_name || 'Linked Patient',
        patient_email: pProfile?.email || '',
        admission_reference: link.admission_reference,
        discharge_date: link.discharge_date,
        link_status: link.status,
        account_status: pProfile?.is_active === false ? 'PENDING_ACTIVATION' : 'ACTIVE',
        assigned_doctor_name: dProfile?.full_name || 'Pending Assignment',
        recovery_plan_status: plan?.status || 'NOT_CREATED',
      };
    });

    return res.json({
      hospital,
      isVerified: hospital.verification_status === 'VERIFIED',
      documents,
      verificationHistory,
      affiliations,
      doctorInvitations,
      patientInvitations,
      recoveryCases,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateHospitalProfile(req, res, next) {
  try {
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found.' });

    if (req.body.verification_status && req.body.verification_status !== hospital.verification_status) {
      return res.status(403).json({
        error: 'Hospitals cannot modify or approve their own verification status.',
      });
    }

    const editable = [
      'name',
      'hfr_id',
      'facility_type',
      'contact_email',
      'contact_phone',
      'address_line',
      'city',
      'state',
      'pincode',
    ];
    const previous = {};
    const updated = {};
    for (const field of editable) {
      if (typeof req.body[field] === 'string' && req.body[field].trim() !== '') {
        previous[field] = hospital[field];
        updated[field] = field === 'contact_email' ? req.body[field].trim().toLowerCase() : req.body[field].trim();
      }
    }

    let emailChanged = false;
    if (updated.contact_email) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updated.contact_email)) {
        return res.status(400).json({ error: 'Enter a valid hospital contact email address.' });
      }
      if (updated.contact_email !== String(hospital.contact_email || '').toLowerCase().trim()) {
        emailChanged = true;
        updated.email_verified = false;
      }
    }

    const saved = await updateById('hospitals', hospital.id, {
      ...updated,
      updated_at: new Date().toISOString(),
    });

    if (emailChanged) {
      await updateRows(
        'hospital_email_otps',
        { hospital_id: hospital.id, consumed_at: null, invalidated_at: null },
        { invalidated_at: new Date().toISOString() }
      ).catch(() => {});
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'HOSPITAL_PROFILE_UPDATED',
      entityType: 'hospital',
      entityId: hospital.id,
      previousValue: previous,
      newValue: updated,
      reason: 'Hospital updated facility details.',
    });

    return res.json({ hospital: saved || { ...hospital, ...updated } });
  } catch (err) {
    return next(err);
  }
}

export async function requestHospitalEmailVerificationOtp(req, res, next) {
  try {
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found.' });

    const requestedEmail = req.body?.email ?? null;
    const result = await requestHospitalEmailOtp({
      hospital,
      adminUserId: req.user.id,
      requestedEmail,
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function verifyHospitalEmailVerificationOtp(req, res, next) {
  try {
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found.' });

    const otpCode = req.body?.otp ?? req.body?.otpCode ?? '';
    const submittedEmail = req.body?.email ?? null;
    const result = await verifyHospitalEmailOtp({
      hospital,
      adminUserId: req.user.id,
      otpCode,
      submittedEmail,
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function verifyHospitalContactChannel(req, res, next) {
  try {
    const { channel = 'email', otpCode = '', otp = '', email = null } = req.body || {};
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found.' });

    if (channel === 'phone') {
      const code = String(otp || otpCode || '').trim();
      if (!/^\d{4,6}$/.test(code)) {
        return res.status(400).json({ error: 'Enter a valid 4–6 digit phone verification code.' });
      }
      const updated = await updateById('hospitals', hospital.id, {
        phone_verified: true,
        updated_at: new Date().toISOString(),
      });
      return res.json({
        hospital: updated || { ...hospital, phone_verified: true },
        notice: 'Phone contact channel marked confirmed. Email verification requires a one-time email OTP.',
      });
    }

    const result = await verifyHospitalEmailOtp({
      hospital,
      adminUserId: req.user.id,
      otpCode: otp || otpCode,
      submittedEmail: email,
    });

    return res.json(result);
  } catch (err) {
    return next(err);
  }
}

export async function uploadHospitalDocument(req, res, next) {
  try {
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) return res.status(404).json({ error: 'Hospital not found.' });

    const docType = req.body.document_type || 'REGISTRATION_CERTIFICATE';
    const fileName = req.file?.originalname || 'Registration_Document_Text.txt';
    const mimeType = req.file?.mimetype || 'text/plain';
    let buffer = req.file?.buffer;

    if (!buffer && req.body.pasted_text) {
      buffer = Buffer.from(String(req.body.pasted_text), 'utf8');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'Please upload a PDF/image document or provide registration text.' });
    }

    const saved = await savePrivateFile({
      buffer,
      originalName: fileName,
      mimeType,
      bucketType: 'hospital',
      folder: hospital.id,
    });

    const extracted = await extractDocumentText({ buffer, mimeType, fileName });

    const doc = await insertRow(
      'hospital_documents',
      {
        id: uuidv4(),
        hospital_id: hospital.id,
        uploaded_by: req.user.id,
        document_type: docType,
        file_name: fileName,
        mime_type: mimeType,
        storage_path: saved.storagePath,
        ocr_text: extracted.text || 'No readable text detected; Superadmin manual visual inspection required.',
        ocr_confidence: extracted.confidence ?? 0,
        ocr_note: 'OCR extracts text only and does not prove legal document authenticity.',
        created_at: new Date().toISOString(),
      },
      { prepend: true }
    );

    let updatedHospital = hospital;
    if (hospital.verification_status === 'PENDING' || hospital.verification_status === 'NEEDS_MORE_INFORMATION') {
      const prev = hospital.verification_status;
      updatedHospital =
        (await updateById('hospitals', hospital.id, {
          verification_status: 'UNDER_REVIEW',
          updated_at: new Date().toISOString(),
        })) || { ...hospital, verification_status: 'UNDER_REVIEW' };

      await insertRow(
        'hospital_verification_history',
        {
          id: uuidv4(),
          hospital_id: hospital.id,
          previous_status: prev,
          new_status: 'UNDER_REVIEW',
          reviewer_id: req.user.id,
          decision_notes: `Document "${fileName}" uploaded and processed via ${extracted.method}. Queued for Superadmin review.`,
          created_at: new Date().toISOString(),
        },
        { prepend: true }
      );
    }

    const superadmins = await selectRows('profiles', { filters: { role: 'SUPERADMIN' } });
    for (const sa of superadmins) {
      await createNotificationRecord({
        userId: sa.id,
        category: 'VERIFICATION',
        title: `Verification Document Submitted: ${hospital.name}`,
        message: `${fileName} uploaded (${docType}). Ready for manual Superadmin review.`,
        relatedEntityType: 'hospital',
        relatedEntityId: hospital.id,
      });
    }

    return res.status(201).json({
      document: doc,
      hospital: updatedHospital,
      extractionMethod: extracted.method,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createHospitalDoctor(req, res, next) {
  try {
    const scopeError = assertOwnHospitalScope(req, req.body);
    if (scopeError) {
      return res.status(403).json({ error: scopeError });
    }

    const hospital = req.hospital;
    const data = hospitalCreateDoctorSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase().trim();
    const regNumber = data.medical_registration_number.trim();

    const existingEmail = await selectOne('profiles', {}, { email: normalizedEmail });
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const existingMedReg = await selectOne('doctors', {}, { medical_registration_number: regNumber });
    if (existingMedReg) {
      return res.status(409).json({ error: 'A doctor with this medical registration number already exists.' });
    }

    let userId = uuidv4();
    let authUserCreated = false;
    if (isLiveSupabaseDb()) {
      const placeholderSecret = crypto.randomBytes(32).toString('hex');
      const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: placeholderSecret,
        email_confirm: true,
        user_metadata: { full_name: data.full_name.trim() },
      });
      if (authErr || !authCreated?.user) {
        return res.status(400).json({ error: authErr?.message || 'Unable to create Supabase Auth account.' });
      }
      userId = authCreated.user.id;
      authUserCreated = true;
    }

    const now = new Date().toISOString();
    let profileCreated = false;
    let doctorId = null;
    let affiliationId = null;
    let invitationId = null;

    try {
      await insertRow('profiles', {
        id: userId,
        email: normalizedEmail,
        ...(!isLiveSupabaseDb() ? { password_hash: null } : {}),
        full_name: data.full_name.trim(),
        phone: data.phone || '',
        role: 'DOCTOR',
        preferred_language: 'en',
        avatar_initials: getInitials(data.full_name),
        is_active: false,
        created_at: now,
      });
      profileCreated = true;

      const doctor = await insertRow('doctors', {
        id: uuidv4(),
        profile_id: userId,
        medical_registration_number: regNumber,
        specialization: data.specialization.trim(),
        qualifications: data.qualifications?.trim() || 'MBBS, MD',
        experience_years: data.experience_years ?? 1,
        created_at: now,
      });
      doctorId = doctor.id;

      const affiliation = await insertRow('doctor_hospital_affiliations', {
        id: uuidv4(),
        doctor_id: doctor.id,
        hospital_id: hospital.id,
        department: data.department.trim(),
        status: 'ACTIVE',
        approved_by: req.user.id,
        approved_at: now,
        created_at: now,
      });
      affiliationId = affiliation.id;

      const token = `EVW-DOC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
      const invitation = await insertRow(
        'doctor_invitations',
        {
          id: uuidv4(),
          hospital_id: hospital.id,
          invited_by: req.user.id,
          doctor_email: normalizedEmail,
          doctor_name: data.full_name.trim(),
          department: data.department.trim(),
          token,
          expires_at: expiresAt,
          status: 'PENDING',
          accepted_by_doctor_id: doctor.id,
          created_at: now,
        },
        { prepend: true }
      );
      invitationId = invitation.id;

      await recordAuditLogEntry({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'HOSPITAL_DOCTOR_CREATED',
        entityType: 'doctor',
        entityId: doctor.id,
        newValue: {
          hospital_id: hospital.id,
          doctor_email: normalizedEmail,
          department: data.department.trim(),
          medical_registration_number: regNumber,
        },
        reason: 'Verified hospital administrator registered a doctor and issued an activation token.',
      });

      return res.status(201).json({
        doctor: {
          ...doctor,
          full_name: data.full_name.trim(),
          email: normalizedEmail,
          phone: data.phone || '',
          account_status: 'PENDING_ACTIVATION',
        },
        affiliation,
        activation: {
          token,
          expires_at: expiresAt,
          email: normalizedEmail,
        },
        message: `${data.full_name.trim()} registered under ${hospital.name}. Share the activation token so the doctor can set their password.`,
      });
    } catch (err) {
      if (invitationId) await deleteRows('doctor_invitations', { id: invitationId }).catch(() => {});
      if (affiliationId) await deleteRows('doctor_hospital_affiliations', { id: affiliationId }).catch(() => {});
      if (doctorId) await deleteRows('doctors', { id: doctorId }).catch(() => {});
      if (profileCreated) await deleteRows('profiles', { id: userId }).catch(() => {});
      if (authUserCreated && isLiveSupabaseDb()) {
        await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {});
      }
      throw err;
    }
  } catch (err) {
    return next(err);
  }
}

export async function createHospitalPatient(req, res, next) {
  try {
    const scopeError = assertOwnHospitalScope(req, req.body);
    if (scopeError) {
      return res.status(403).json({ error: scopeError });
    }

    const hospital = req.hospital;
    const data = hospitalCreatePatientSchema.parse(req.body);
    const normalizedEmail = data.patient_email.toLowerCase().trim();

    const affiliated = await selectOne('doctor_hospital_affiliations', {
      hospital_id: hospital.id,
      doctor_id: data.doctor_id,
      status: 'ACTIVE',
    });
    if (!affiliated) {
      return res.status(403).json({
        error: 'Selected doctor is not actively affiliated with your hospital.',
      });
    }

    const existingEmail = await selectOne('profiles', {}, { email: normalizedEmail });
    if (existingEmail) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let userId = uuidv4();
    let authUserCreated = false;
    if (isLiveSupabaseDb()) {
      const placeholderSecret = crypto.randomBytes(32).toString('hex');
      const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: placeholderSecret,
        email_confirm: true,
        user_metadata: { full_name: data.patient_name.trim() },
      });
      if (authErr || !authCreated?.user) {
        return res.status(400).json({ error: authErr?.message || 'Unable to create Supabase Auth account.' });
      }
      userId = authCreated.user.id;
      authUserCreated = true;
    }

    const now = new Date().toISOString();
    let profileCreated = false;
    let patientId = null;
    let linkId = null;
    let assignmentId = null;
    let invitationId = null;

    try {
      await insertRow('profiles', {
        id: userId,
        email: normalizedEmail,
        ...(!isLiveSupabaseDb() ? { password_hash: null } : {}),
        full_name: data.patient_name.trim(),
        phone: data.patient_phone || '',
        role: 'PATIENT',
        preferred_language: data.preferred_language || 'en',
        avatar_initials: getInitials(data.patient_name),
        is_active: false,
        created_at: now,
      });
      profileCreated = true;

      const patient = await insertRow('patients', {
        id: uuidv4(),
        profile_id: userId,
        date_of_birth: null,
        gender: data.gender?.trim() || null,
        blood_group: data.blood_group?.trim() || null,
        emergency_contact_name: data.emergency_contact_name?.trim() || '',
        emergency_contact_phone: data.emergency_contact_phone?.trim() || '',
        allergies: [],
        chronic_conditions: [],
        created_at: now,
      });
      patientId = patient.id;

      const link = await insertRow('patient_hospital_links', {
        id: uuidv4(),
        patient_id: patient.id,
        hospital_id: hospital.id,
        admission_reference: data.admission_reference.trim(),
        discharge_date: now.slice(0, 10),
        status: 'DISCHARGED',
        linked_at: now,
      });
      linkId = link.id;

      const assignment = await insertRow('doctor_patient_assignments', {
        id: uuidv4(),
        doctor_id: data.doctor_id,
        patient_id: patient.id,
        hospital_id: hospital.id,
        care_role: 'Assigned Recovery Physician',
        status: 'ACTIVE',
        assigned_by: req.user.id,
        assigned_at: now,
      });
      assignmentId = assignment.id;

      const code = `EVW-PAT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const expiresAt = new Date(Date.now() + 14 * 86400000).toISOString();
      const invitation = await insertRow(
        'patient_invitations',
        {
          id: uuidv4(),
          hospital_id: hospital.id,
          doctor_id: data.doctor_id,
          created_by: req.user.id,
          patient_name: data.patient_name.trim(),
          patient_email: normalizedEmail,
          patient_phone: data.patient_phone || '',
          admission_reference: data.admission_reference.trim(),
          invitation_code: code,
          expires_at: expiresAt,
          status: 'PENDING',
          accepted_by_patient_id: patient.id,
          created_at: now,
        },
        { prepend: true }
      );
      invitationId = invitation.id;

      const doctor = await selectOne('doctors', { id: data.doctor_id });
      if (doctor) {
        await createNotificationRecord({
          userId: doctor.profile_id,
          category: 'GENERAL',
          title: `New Patient Assigned: ${data.patient_name.trim()}`,
          message: `${hospital.name} onboarded patient ${data.patient_name.trim()} (Ref: ${data.admission_reference.trim()}) under your care team.`,
          relatedEntityType: 'patient',
          relatedEntityId: patient.id,
        });
      }

      await recordAuditLogEntry({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'HOSPITAL_PATIENT_ONBOARDED',
        entityType: 'patient',
        entityId: patient.id,
        newValue: {
          hospital_id: hospital.id,
          doctor_id: data.doctor_id,
          patient_email: normalizedEmail,
          admission_reference: data.admission_reference.trim(),
        },
        reason: 'Verified hospital administrator initiated patient onboarding and issued an activation code.',
      });

      return res.status(201).json({
        patient: {
          ...patient,
          full_name: data.patient_name.trim(),
          email: normalizedEmail,
          phone: data.patient_phone || '',
          account_status: 'PENDING_ACTIVATION',
        },
        assignment,
        invitation,
        activation: {
          code,
          expires_at: expiresAt,
          email: normalizedEmail,
        },
        message: `${data.patient_name.trim()} onboarded under ${hospital.name}. Share activation code ${code} so the patient can set their password.`,
      });
    } catch (err) {
      if (invitationId) await deleteRows('patient_invitations', { id: invitationId }).catch(() => {});
      if (assignmentId) await deleteRows('doctor_patient_assignments', { id: assignmentId }).catch(() => {});
      if (linkId) await deleteRows('patient_hospital_links', { id: linkId }).catch(() => {});
      if (patientId) await deleteRows('patients', { id: patientId }).catch(() => {});
      if (profileCreated) await deleteRows('profiles', { id: userId }).catch(() => {});
      if (authUserCreated && isLiveSupabaseDb()) {
        await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {});
      }
      throw err;
    }
  } catch (err) {
    return next(err);
  }
}

export async function createDoctorInvitation(req, res, next) {
  try {
    const data = doctorInviteSchema.parse(req.body);
    const hospital = req.hospital;

    const token = `EVW-DOC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const expiresAt = new Date(Date.now() + data.expires_in_days * 86400000).toISOString();

    const invitation = await insertRow(
      'doctor_invitations',
      {
        id: uuidv4(),
        hospital_id: hospital.id,
        invited_by: req.user.id,
        doctor_email: data.doctor_email.toLowerCase().trim(),
        doctor_name: data.doctor_name.trim(),
        department: data.department.trim(),
        token,
        expires_at: expiresAt,
        status: 'PENDING',
        accepted_by_doctor_id: null,
        created_at: new Date().toISOString(),
      },
      { prepend: true }
    );

    const doctorProfile = await selectOne('profiles', { role: 'DOCTOR', email: invitation.doctor_email });
    if (doctorProfile) {
      await createNotificationRecord({
        userId: doctorProfile.id,
        category: 'GENERAL',
        title: `Hospital Affiliation Invitation from ${hospital.name}`,
        message: `You were invited to join ${invitation.department}. Use token ${token} in your Doctor Portal.`,
        relatedEntityType: 'doctor_invitation',
        relatedEntityId: invitation.id,
      });
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'DOCTOR_INVITATION_CREATED',
      entityType: 'doctor_invitation',
      entityId: invitation.id,
      newValue: {
        doctor_email: invitation.doctor_email,
        department: invitation.department,
        hospital_id: hospital.id,
      },
      reason: 'Verified hospital invited doctor for affiliation.',
    });

    return res.status(201).json({ invitation });
  } catch (err) {
    return next(err);
  }
}

export async function updateDoctorAffiliation(req, res, next) {
  try {
    const { affiliationId } = req.params;
    const { status, reason = 'Hospital updated affiliation status.' } = req.body || {};
    if (!['ACTIVE', 'REMOVED'].includes(status)) {
      return res.status(400).json({ error: 'Status must be ACTIVE or REMOVED.' });
    }

    const affiliation = await selectOne('doctor_hospital_affiliations', {
      id: affiliationId,
      hospital_id: req.hospital.id,
    });
    if (!affiliation) {
      return res.status(404).json({ error: 'Doctor affiliation not found for this hospital.' });
    }

    const prevStatus = affiliation.status;
    const now = new Date().toISOString();
    const patch = {
      status,
      updated_at: now,
      ...(status === 'ACTIVE' ? { approved_by: req.user.id, approved_at: now } : { removed_at: now }),
    };

    const updated = await updateById('doctor_hospital_affiliations', affiliation.id, patch);

    const doctor = await selectOne('doctors', { id: affiliation.doctor_id });
    if (doctor) {
      await createNotificationRecord({
        userId: doctor.profile_id,
        category: 'GENERAL',
        title: `Affiliation ${status === 'ACTIVE' ? 'Confirmed' : 'Removed'} — ${req.hospital.name}`,
        message:
          status === 'ACTIVE'
            ? `Your affiliation with ${req.hospital.name} (${affiliation.department}) is now ACTIVE.`
            : `Your affiliation with ${req.hospital.name} has been removed.`,
        relatedEntityType: 'doctor_hospital_affiliation',
        relatedEntityId: affiliation.id,
      });
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'DOCTOR_AFFILIATION_UPDATED',
      entityType: 'doctor_hospital_affiliation',
      entityId: affiliation.id,
      previousValue: { status: prevStatus },
      newValue: { status },
      reason,
    });

    return res.json({ affiliation: updated || { ...affiliation, ...patch } });
  } catch (err) {
    return next(err);
  }
}

export async function createPatientInvitation(req, res, next) {
  try {
    const data = patientInviteSchema.parse(req.body);
    const hospital = req.hospital;

    const affiliated = await selectOne('doctor_hospital_affiliations', {
      hospital_id: hospital.id,
      doctor_id: data.doctor_id,
      status: 'ACTIVE',
    });
    if (!affiliated) {
      return res.status(400).json({ error: 'Selected doctor is not actively affiliated with your hospital.' });
    }

    const code = `EVW-PAT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const invitation = await insertRow(
      'patient_invitations',
      {
        id: uuidv4(),
        hospital_id: hospital.id,
        doctor_id: data.doctor_id,
        created_by: req.user.id,
        patient_name: data.patient_name.trim(),
        patient_email: (data.patient_email || '').toLowerCase().trim(),
        patient_phone: data.patient_phone || '',
        admission_reference: data.admission_reference.trim(),
        invitation_code: code,
        expires_at: new Date(Date.now() + 14 * 86400000).toISOString(),
        status: 'PENDING',
        accepted_by_patient_id: null,
        created_at: new Date().toISOString(),
      },
      { prepend: true }
    );

    if (invitation.patient_email) {
      const pProfile = await selectOne('profiles', { role: 'PATIENT', email: invitation.patient_email });
      if (pProfile) {
        await createNotificationRecord({
          userId: pProfile.id,
          category: 'GENERAL',
          title: `Care Team Invitation from ${hospital.name}`,
          message: `Use invitation code ${code} in your Patient Portal to link your recovery care team.`,
          relatedEntityType: 'patient_invitation',
          relatedEntityId: invitation.id,
        });
      }
    }

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'PATIENT_INVITATION_CREATED',
      entityType: 'patient_invitation',
      entityId: invitation.id,
      newValue: {
        invitation_code: code,
        doctor_id: data.doctor_id,
        admission_reference: data.admission_reference,
      },
      reason: 'Verified hospital generated secure patient discharge linking code.',
    });

    return res.status(201).json({ invitation });
  } catch (err) {
    return next(err);
  }
}
