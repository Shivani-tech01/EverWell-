import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { env, getConfiguredAdminPassword, isPasswordOnlySuperadminEnabled } from '../config/env.js';
import { supabaseAdmin, createEphemeralAnonClient } from '../config/supabase.js';
import {
  signSessionToken,
  signDemoAdminToken,
  signSuperadminPasswordToken,
  isDesignatedSuperadminEmail,
  isSuperadminEnforcementActive,
} from '../middleware/auth.js';
import {
  isLiveSupabaseDb,
  selectRows,
  selectOne,
  countRows,
  insertRow,
  updateById,
  deleteRows,
  recordAuditLogEntry,
  createNotificationRecord,
} from '../repositories/db.js';
import {
  findDoctorByProfileId,
  findPatientByProfileId,
  findHospitalByAdminUserId,
} from '../services/authLookup.js';
import {
  registerSchema,
  loginSchema,
  adminLoginSchema,
  activateAccountSchema,
} from '../validators/schemas.js';
import { requestHospitalEmailOtp } from '../services/hospitalOtpService.js';
import { isEmailDeliveryConfigured } from '../services/emailService.js';

function sanitizeProfile(p) {
  return {
    id: p.id,
    email: p.email,
    full_name: p.full_name,
    phone: p.phone,
    role: p.role,
    preferred_language: p.preferred_language,
    avatar_initials: p.avatar_initials,
    created_at: p.created_at,
  };
}

export function getInitials(name = '') {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0].toUpperCase())
      .join('') || 'EW'
  );
}

async function getRoleContext(profile) {
  if (profile.role === 'DOCTOR') return { doctor: await findDoctorByProfileId(profile.id) };
  if (profile.role === 'PATIENT') return { patient: await findPatientByProfileId(profile.id) };
  if (profile.role === 'HOSPITAL_ADMIN') return { hospital: await findHospitalByAdminUserId(profile.id) };
  return {};
}

function verifyTempAdminPassword(candidate = '') {
  const configured = getConfiguredAdminPassword();
  if (!configured) return false;
  const candidateDigest = crypto.createHash('sha256').update(String(candidate)).digest();
  const configuredDigest = crypto.createHash('sha256').update(configured).digest();
  return crypto.timingSafeEqual(candidateDigest, configuredDigest);
}

async function createHospitalFacilityRecords({
  data,
  userId,
  normalizedEmail,
  decisionNotes = 'Hospital application created via registration portal.',
}) {
  const hospitalId = uuidv4();
  const hospital = await insertRow('hospitals', {
    id: hospitalId,
    admin_user_id: userId,
    name: data.hospital_name.trim(),
    registration_number: data.hospital_registration_number.trim(),
    hfr_id: data.hfr_id?.trim() || '',
    facility_type: data.facility_type?.trim() || 'Multi-Specialty Hospital',
    contact_email: normalizedEmail,
    contact_phone: data.phone || '+91-0000000000',
    email_verified: false,
    phone_verified: false,
    address_line: data.address_line?.trim() || 'Address pending submission',
    city: data.city?.trim() || 'City pending',
    state: data.state?.trim() || 'State pending',
    pincode: data.pincode?.trim() || '',
    verification_status: 'PENDING',
    verification_notes:
      'Newly registered hospital. Please verify contact channels and upload registration documents.',
    verified_by: null,
    verified_at: null,
    created_at: new Date().toISOString(),
  });

  await insertRow(
    'hospital_verification_history',
    {
      id: uuidv4(),
      hospital_id: hospitalId,
      previous_status: null,
      new_status: 'PENDING',
      reviewer_id: userId,
      decision_notes: decisionNotes,
      created_at: new Date().toISOString(),
    },
    { prepend: true }
  );

  const superadmins = await selectRows('profiles', { filters: { role: 'SUPERADMIN' } });
  for (const sa of superadmins) {
    await createNotificationRecord({
      userId: sa.id,
      category: 'VERIFICATION',
      title: `New Hospital Application: ${hospital.name}`,
      message: `Registration #${hospital.registration_number} is awaiting contact verification and document submission.`,
      relatedEntityType: 'hospital',
      relatedEntityId: hospitalId,
    });
  }

  return hospital;
}

export async function getDemoAccounts(req, res) {
  if (!env.demoMode) {
    return res.status(404).json({ error: 'Demo accounts are disabled in live mode.' });
  }
  return res.json({
    demoMode: true,
    demoAdminAvailable: Boolean(env.demoMode && isPasswordOnlySuperadminEnabled()),
    note: 'Development-only fictional demo accounts. Password for all demo accounts: EverwellDemo@2026',
    superadminNote:
      'Superadmin access is restricted exclusively to the designated platform owner account. Sign in via the form using your provisioned credentials.',
    accounts: [
      { role: 'PATIENT', label: 'Arjun Verma (Post-Angioplasty, Active Plan)', email: 'arjun.verma@everwell.demo' },
      { role: 'PATIENT', label: 'Sunita Sharma (Knee Rehab, Hindi Preferred)', email: 'sunita.sharma@everwell.demo' },
      { role: 'DOCTOR', label: 'Dr. Ananya Rao (Cardiology, Draft Plan Ready)', email: 'dr.ananya@everwell.demo' },
      { role: 'DOCTOR', label: 'Dr. Siddharth Menon (Orthopedic Rehab)', email: 'dr.siddharth@everwell.demo' },
      { role: 'HOSPITAL_ADMIN', label: 'Sahayadri Hospital (VERIFIED)', email: 'admin@sahayadri.demo' },
      { role: 'HOSPITAL_ADMIN', label: 'Narmada Care Hospital (UNDER_REVIEW)', email: 'admin@narmadacare.demo' },
    ],
  });
}

export async function adminLogin(req, res, next) {
  try {
    if (!isPasswordOnlySuperadminEnabled()) {
      if (!env.demoMode) {
        return res.status(403).json({
          error: 'Password-only Superadmin login is disabled until SUPERADMIN_PASSWORD is configured on the server.',
        });
      }
      return res.status(503).json({
        error: 'Admin login is disabled because neither DEMO_ADMIN_PASSWORD nor SUPERADMIN_PASSWORD is configured on the server.',
      });
    }

    const { password } = adminLoginSchema.parse(req.body);
    if (!verifyTempAdminPassword(password)) {
      return res.status(401).json({ error: 'Invalid Admin password.' });
    }

    if (env.demoMode) {
      const token = signDemoAdminToken();
      return res.json({
        token,
        user: {
          id: 'demo-admin',
          email: '',
          full_name: 'Admin',
          phone: '',
          role: 'SUPERADMIN',
          preferred_language: 'en',
          avatar_initials: 'AD',
          is_demo_admin: true,
        },
        context: {},
      });
    }

    const profile = await selectOne('profiles', {}, { email: env.designatedSuperadminEmail });
    if (
      !profile ||
      !profile.is_active ||
      profile.role !== 'SUPERADMIN' ||
      !isDesignatedSuperadminEmail(profile.email)
    ) {
      return res.status(403).json({
        error: 'Designated Superadmin account is not provisioned or inactive.',
      });
    }

    const token = signSuperadminPasswordToken(profile);
    await recordAuditLogEntry({
      actorUserId: profile.id,
      actorRole: 'SUPERADMIN',
      action: 'SUPERADMIN_PASSWORD_LOGIN',
      entityType: 'profile',
      entityId: profile.id,
      newValue: { sessionType: 'SUPERADMIN_PASSWORD' },
      reason: 'Designated platform owner signed in via password-only Superadmin authentication.',
    });

    return res.json({
      token,
      user: sanitizeProfile(profile),
      context: {},
    });
  } catch (err) {
    return next(err);
  }
}

export async function register(req, res, next) {
  try {
    const requestedRole = String(req.body?.role || 'HOSPITAL_ADMIN').toUpperCase().trim();
    if (requestedRole === 'SUPERADMIN') {
      return res.status(403).json({
        error: 'Superadmin accounts cannot be created through public registration.',
      });
    }
    if (requestedRole !== 'HOSPITAL_ADMIN') {
      return res.status(403).json({
        error:
          'Public registration is restricted exclusively to hospitals. Doctor and Patient accounts must be created by a verified Hospital Administrator.',
      });
    }

    const data = registerSchema.parse({ ...req.body, role: 'HOSPITAL_ADMIN' });
    const normalizedEmail = data.email.toLowerCase().trim();

    const existing = await selectOne('profiles', {}, { email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    let userId = uuidv4();
    let authUserCreated = false;
    let sessionToken = null;
    let passwordHash = null;
    let createdRoleTable = null;
    let createdRoleId = null;

    if (isLiveSupabaseDb()) {
      const checkAnon = createEphemeralAnonClient();
      if (!checkAnon) {
        return res.status(500).json({
          error: 'Supabase anonymous key is not configured on the server; cannot issue live session tokens.',
        });
      }
      const { data: authCreated, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail,
        password: data.password,
        email_confirm: true,
        user_metadata: { full_name: data.full_name.trim() },
      });
      if (authErr || !authCreated?.user) {
        return res.status(400).json({ error: authErr?.message || 'Unable to create Supabase Auth account.' });
      }
      userId = authCreated.user.id;
      authUserCreated = true;
    } else {
      passwordHash = await bcrypt.hash(data.password, 10);
    }

    let profile = null;
    let profileCreated = false;
    let roleContext = null;

    try {
      profile = await insertRow('profiles', {
        id: userId,
        email: normalizedEmail,
        ...(passwordHash ? { password_hash: passwordHash } : {}),
        full_name: data.full_name.trim(),
        phone: data.phone || '',
        role: 'HOSPITAL_ADMIN',
        preferred_language: data.preferred_language || 'en',
        avatar_initials: getInitials(data.full_name),
        is_active: true,
        created_at: new Date().toISOString(),
      });
      profileCreated = true;

      const hospital = await createHospitalFacilityRecords({
        data,
        userId,
        normalizedEmail,
      });
      roleContext = { hospital };
      createdRoleTable = 'hospitals';
      createdRoleId = hospital.id;

      if (isLiveSupabaseDb()) {
        const ephemeralAnon = createEphemeralAnonClient();
        const { data: signInData, error: signInErr } = await ephemeralAnon.auth.signInWithPassword({
          email: normalizedEmail,
          password: data.password,
        });
        if (signInErr || !signInData?.session?.access_token) {
          const err = new Error(
            signInErr?.message || 'Account created in Auth, but initial session sign-in failed. Registration rolled back.'
          );
          err.status = 502;
          throw err;
        }
        sessionToken = signInData.session.access_token;
      } else {
        sessionToken = signSessionToken(profile);
      }
    } catch (roleErr) {
      if (createdRoleTable && createdRoleId) {
        if (createdRoleTable === 'hospitals') {
          await deleteRows('hospital_verification_history', { hospital_id: createdRoleId }).catch(() => {});
          await deleteRows('notifications', { related_entity_id: createdRoleId }).catch(() => {});
        }
        await deleteRows(createdRoleTable, { id: createdRoleId }).catch(() => {});
      }
      if (profileCreated) {
        await deleteRows('profiles', { id: userId }).catch(() => {});
      }
      if (authUserCreated && isLiveSupabaseDb()) {
        await supabaseAdmin.auth.admin.deleteUser(userId).catch(() => {});
      }
      throw roleErr;
    }

    let otpDispatch = null;
    if (data.role === 'HOSPITAL_ADMIN' && roleContext?.hospital) {
      try {
        otpDispatch = await requestHospitalEmailOtp({
          hospital: roleContext.hospital,
          adminUserId: userId,
        });
      } catch (otpErr) {
        otpDispatch = {
          sent: false,
          configured: isEmailDeliveryConfigured(),
          message: otpErr.message || 'Unable to dispatch email verification code right now.',
        };
      }
    }

    await recordAuditLogEntry({
      actorUserId: userId,
      actorRole: 'HOSPITAL_ADMIN',
      action: 'USER_REGISTERED',
      entityType: 'profile',
      entityId: userId,
      newValue: { email: normalizedEmail, role: 'HOSPITAL_ADMIN' },
      reason: 'Hospital created via Everwell public registration.',
    });

    return res.status(201).json({
      token: sessionToken,
      user: sanitizeProfile(profile),
      context: roleContext,
      ...(otpDispatch ? { otpDispatch } : {}),
    });
  } catch (err) {
    return next(err);
  }
}

export async function activateAccount(req, res, next) {
  try {
    const data = activateAccountSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase().trim();
    const normalizedCode = data.activation_code.trim().toUpperCase();

    const docInvite = await selectOne('doctor_invitations', { token: normalizedCode });
    const patInvite = docInvite
      ? null
      : await selectOne('patient_invitations', { invitation_code: normalizedCode });

    const invitation = docInvite || patInvite;
    const isDoctorInvite = Boolean(docInvite);
    if (!invitation) {
      return res.status(404).json({ error: 'Invalid activation code or email.' });
    }
    if (invitation.status !== 'PENDING') {
      return res.status(400).json({ error: `This activation code is already ${invitation.status}.` });
    }
    if (new Date(invitation.expires_at) < new Date()) {
      await updateById(isDoctorInvite ? 'doctor_invitations' : 'patient_invitations', invitation.id, {
        status: 'EXPIRED',
      });
      return res.status(400).json({ error: 'This activation code has expired.' });
    }

    const hospital = await selectOne('hospitals', { id: invitation.hospital_id });
    if (!hospital || hospital.verification_status !== 'VERIFIED') {
      return res.status(403).json({ error: 'Only verified hospitals can activate onboarding accounts.' });
    }

    const invitedEmail = String(
      isDoctorInvite ? invitation.doctor_email : invitation.patient_email || ''
    )
      .toLowerCase()
      .trim();
    if (!invitedEmail || invitedEmail !== normalizedEmail) {
      return res.status(403).json({ error: 'Email address does not match this activation record.' });
    }

    let profile = null;
    if (isDoctorInvite && invitation.accepted_by_doctor_id) {
      const doctor = await selectOne('doctors', { id: invitation.accepted_by_doctor_id });
      profile = doctor ? await selectOne('profiles', { id: doctor.profile_id }) : null;
    } else if (!isDoctorInvite && invitation.accepted_by_patient_id) {
      const patient = await selectOne('patients', { id: invitation.accepted_by_patient_id });
      profile = patient ? await selectOne('profiles', { id: patient.profile_id }) : null;
    }

    if (!profile || profile.email.toLowerCase().trim() !== normalizedEmail) {
      return res.status(400).json({
        error: 'This invitation code is not linked to a pending account activation.',
      });
    }

    const now = new Date().toISOString();
    let sessionToken = null;
    let updatedProfile = profile;

    if (isLiveSupabaseDb()) {
      const ephemeralAnon = createEphemeralAnonClient();
      if (!ephemeralAnon) {
        return res.status(500).json({
          error: 'Supabase anonymous key is not configured on the server; cannot issue live session tokens.',
        });
      }
      const { error: authUpdateErr } = await supabaseAdmin.auth.admin.updateUserById(profile.id, {
        password: data.password,
        email_confirm: true,
      });
      if (authUpdateErr) {
        return res.status(400).json({ error: authUpdateErr.message || 'Unable to set account password.' });
      }
      updatedProfile =
        (await updateById('profiles', profile.id, { is_active: true, updated_at: now })) || {
          ...profile,
          is_active: true,
        };
      const { data: signInData, error: signInErr } = await ephemeralAnon.auth.signInWithPassword({
        email: normalizedEmail,
        password: data.password,
      });
      if (signInErr || !signInData?.session?.access_token) {
        return res.status(502).json({ error: 'Account activated, but automatic sign-in failed. Please sign in manually.' });
      }
      sessionToken = signInData.session.access_token;
    } else {
      const passwordHash = await bcrypt.hash(data.password, 10);
      updatedProfile =
        (await updateById('profiles', profile.id, {
          password_hash: passwordHash,
          is_active: true,
          updated_at: now,
        })) || { ...profile, password_hash: passwordHash, is_active: true };
      sessionToken = signSessionToken(updatedProfile);
    }

    await updateById(isDoctorInvite ? 'doctor_invitations' : 'patient_invitations', invitation.id, {
      status: 'ACCEPTED',
    });

    const context = await getRoleContext(updatedProfile);

    await recordAuditLogEntry({
      actorUserId: updatedProfile.id,
      actorRole: updatedProfile.role,
      action: 'ACCOUNT_ACTIVATED',
      entityType: 'profile',
      entityId: updatedProfile.id,
      newValue: { email: normalizedEmail, role: updatedProfile.role, hospital_id: hospital.id },
      reason: 'Hospital-onboarded user activated account and set their own password.',
    });

    return res.json({
      token: sessionToken,
      user: sanitizeProfile(updatedProfile),
      context,
      message: `Account activated for ${hospital.name}. Welcome to Everwell!`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();

    if (isLiveSupabaseDb()) {
      const ephemeralAnon = createEphemeralAnonClient();
      if (!ephemeralAnon) {
        return res.status(500).json({ error: 'Supabase anonymous key is not configured on the server.' });
      }
      const { data: signInData, error: authErr } = await ephemeralAnon.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (authErr || !signInData?.session?.access_token || !signInData?.user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const profile = await selectOne('profiles', { id: signInData.user.id });
      if (!profile || !profile.is_active) {
        return res.status(401).json({ error: 'Account profile not found or inactive.' });
      }
      if (profile.role === 'SUPERADMIN' && profile.email.toLowerCase().trim() !== env.designatedSuperadminEmail) {
        return res.status(403).json({
          error: 'Superadmin access is restricted exclusively to the designated platform owner account.',
        });
      }
      const context = await getRoleContext(profile);
      return res.json({
        token: signInData.session.access_token,
        user: sanitizeProfile(profile),
        context,
      });
    }

    const profile = await selectOne('profiles', {}, { email: normalizedEmail });
    if (!profile || !profile.is_active) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (profile.role === 'SUPERADMIN' && isSuperadminEnforcementActive() && !isDesignatedSuperadminEmail(profile.email)) {
      return res.status(403).json({
        error: 'Superadmin access is restricted exclusively to the designated platform owner account.',
      });
    }

    const valid = await bcrypt.compare(password, profile.password_hash || '');
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signSessionToken(profile);
    const context = await getRoleContext(profile);

    return res.json({
      token,
      user: sanitizeProfile(profile),
      context,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    if (req.user?.is_demo_admin) {
      if (!env.demoMode) {
        return res.status(403).json({
          error: 'Demo Admin sessions are disabled outside Demo Mode.',
        });
      }
      return res.json({
        user: {
          id: 'demo-admin',
          email: '',
          full_name: 'Admin',
          phone: '',
          role: 'SUPERADMIN',
          preferred_language: 'en',
          avatar_initials: 'AD',
          is_demo_admin: true,
        },
        context: {},
        unreadNotifications: 0,
      });
    }

    const profile = await selectOne('profiles', { id: req.user.id });
    if (!profile) return res.status(404).json({ error: 'Profile not found.' });
    if (profile.role === 'SUPERADMIN' && isSuperadminEnforcementActive() && !isDesignatedSuperadminEmail(profile.email)) {
      return res.status(403).json({
        error: 'Superadmin access is restricted exclusively to the designated platform owner account.',
      });
    }

    const unreadNotifications = await countRows('notifications', {
      filters: { user_id: req.user.id, is_read: false },
    });
    const context = await getRoleContext(profile);

    return res.json({
      user: sanitizeProfile(profile),
      context,
      unreadNotifications,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    if (req.user?.is_demo_admin) {
      return res.status(403).json({
        error: 'Demo Admin session preferences cannot modify user profiles.',
      });
    }

    const profile = await selectOne('profiles', { id: req.user.id });
    if (!profile) return res.status(404).json({ error: 'Profile not found.' });
    if (profile.role === 'SUPERADMIN' && isSuperadminEnforcementActive() && !isDesignatedSuperadminEmail(profile.email)) {
      return res.status(403).json({
        error: 'Superadmin access is restricted exclusively to the designated platform owner account.',
      });
    }

    if (req.body.role && req.body.role !== profile.role) {
      return res.status(403).json({ error: 'Role cannot be changed from client requests.' });
    }

    const patch = { updated_at: new Date().toISOString() };
    if (typeof req.body.full_name === 'string' && req.body.full_name.trim().length >= 2) {
      patch.full_name = req.body.full_name.trim();
      patch.avatar_initials = getInitials(patch.full_name);
    }
    if (typeof req.body.phone === 'string') {
      patch.phone = req.body.phone.trim();
    }
    if (req.body.preferred_language === 'en' || req.body.preferred_language === 'hi') {
      patch.preferred_language = req.body.preferred_language;
    }

    const updated = await updateById('profiles', req.user.id, patch);
    return res.json({ user: sanitizeProfile(updated || profile) });
  } catch (err) {
    return next(err);
  }
}
