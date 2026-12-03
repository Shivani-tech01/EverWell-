import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import {
  selectRows,
  insertRow,
  updateById,
  updateRows,
  deleteRows,
  recordAuditLogEntry,
} from '../repositories/db.js';
import {
  sendHospitalVerificationOtp,
  maskEmail,
  resolveEmailProvider,
} from './emailService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email = '') {
  return String(email || '').toLowerCase().trim();
}

function hashOtp({ otp, salt, hospitalId, email }) {
  return crypto
    .createHmac('sha256', env.otpSecret)
    .update(`${salt}:${hospitalId}:${normalizeEmail(email)}:${String(otp).trim()}`)
    .digest('hex');
}

function timingSafeHexEqual(aHex, bHex) {
  const a = Buffer.from(String(aHex || ''), 'hex');
  const b = Buffer.from(String(bHex || ''), 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function requestHospitalEmailOtp({ hospital, adminUserId, requestedEmail = null }) {
  if (!hospital) {
    const err = new Error('Hospital record not found.');
    err.status = 404;
    throw err;
  }

  const registeredEmail = normalizeEmail(hospital.contact_email);
  if (!EMAIL_REGEX.test(registeredEmail)) {
    const err = new Error('A valid hospital email address is required before requesting verification.');
    err.status = 400;
    throw err;
  }

  if (requestedEmail !== null && requestedEmail !== undefined && String(requestedEmail).trim() !== '') {
    const candidate = normalizeEmail(requestedEmail);
    if (candidate !== registeredEmail) {
      const err = new Error('Verification codes can only be sent to your hospital’s registered email address.');
      err.status = 403;
      throw err;
    }
  }

  const existingOtps = await selectRows('hospital_email_otps', {
    filters: { hospital_id: hospital.id },
    orderBy: 'created_at',
    ascending: false,
    limit: 20,
  });

  const cooldownMs = env.hospitalOtpResendCooldownSeconds * 1000;
  const nowMs = Date.now();
  const latestValidAttempt = existingOtps[0];
  if (latestValidAttempt) {
    const elapsedMs = nowMs - new Date(latestValidAttempt.created_at).getTime();
    if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      const err = new Error(`Please wait ${retryAfterSeconds} seconds before requesting another verification code.`);
      err.status = 429;
      err.retryAfterSeconds = retryAfterSeconds;
      throw err;
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  // Invalidate any previously issued unconsumed OTPs for this hospital
  for (const prev of existingOtps) {
    if (!prev.consumed_at && !prev.invalidated_at) {
      await updateById('hospital_email_otps', prev.id, { invalidated_at: nowIso });
    }
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHash = hashOtp({ otp, salt, hospitalId: hospital.id, email: registeredEmail });
  const expiresInSeconds = env.hospitalOtpTtlMinutes * 60;
  const expiresAt = new Date(nowMs + expiresInSeconds * 1000).toISOString();

  const otpRow = await insertRow(
    'hospital_email_otps',
    {
      id: uuidv4(),
      hospital_id: hospital.id,
      admin_user_id: adminUserId || hospital.admin_user_id,
      email: registeredEmail,
      otp_hash: otpHash,
      otp_salt: salt,
      purpose: 'HOSPITAL_EMAIL_VERIFICATION',
      attempt_count: 0,
      max_attempts: env.hospitalOtpMaxAttempts,
      expires_at: expiresAt,
      consumed_at: null,
      invalidated_at: null,
      created_at: nowIso,
    },
    { prepend: true }
  );

  try {
    const dispatch = await sendHospitalVerificationOtp({
      to: registeredEmail,
      hospitalName: hospital.name,
      otp,
      expiresMinutes: env.hospitalOtpTtlMinutes,
    });

    await recordAuditLogEntry({
      actorUserId: adminUserId || hospital.admin_user_id,
      actorRole: 'HOSPITAL_ADMIN',
      action: 'HOSPITAL_EMAIL_OTP_SENT',
      entityType: 'hospital',
      entityId: hospital.id,
      newValue: { email: maskEmail(registeredEmail), provider: dispatch.provider },
      reason: 'One-time email verification code dispatched to hospital email address.',
    });

    return {
      sent: true,
      maskedEmail: maskEmail(registeredEmail),
      expiresInSeconds,
      resendCooldownSeconds: env.hospitalOtpResendCooldownSeconds,
      provider: dispatch.provider,
      message: `Verification code sent to ${maskEmail(registeredEmail)}. Valid for ${env.hospitalOtpTtlMinutes} minutes.`,
    };
  } catch (sendErr) {
    await deleteRows('hospital_email_otps', { id: otpRow.id }).catch(() => {});
    throw sendErr;
  }
}

export async function verifyHospitalEmailOtp({ hospital, adminUserId, otpCode, submittedEmail = null }) {
  if (!hospital) {
    const err = new Error('Hospital record not found.');
    err.status = 404;
    throw err;
  }

  const registeredEmail = normalizeEmail(hospital.contact_email);
  if (submittedEmail !== null && submittedEmail !== undefined && String(submittedEmail).trim() !== '') {
    if (normalizeEmail(submittedEmail) !== registeredEmail) {
      const err = new Error('Cannot verify a different email address than the registered hospital email.');
      err.status = 403;
      throw err;
    }
  }

  const cleanOtp = String(otpCode || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    const err = new Error('Enter the 6-digit verification code sent to your hospital email.');
    err.status = 400;
    throw err;
  }

  const records = await selectRows('hospital_email_otps', {
    filters: { hospital_id: hospital.id, email: registeredEmail },
    orderBy: 'created_at',
    ascending: false,
    limit: 10,
  });

  const activeRecord = records.find((r) => !r.consumed_at && !r.invalidated_at);
  if (!activeRecord) {
    const err = new Error('No active verification code found. Please request a new verification code.');
    err.status = 400;
    throw err;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (new Date(activeRecord.expires_at).getTime() <= nowMs) {
    await updateById('hospital_email_otps', activeRecord.id, { invalidated_at: nowIso });
    const err = new Error('Verification code has expired. Please request a new code.');
    err.status = 400;
    throw err;
  }

  const maxAttempts = Number(activeRecord.max_attempts || env.hospitalOtpMaxAttempts);
  if (Number(activeRecord.attempt_count || 0) >= maxAttempts) {
    await updateById('hospital_email_otps', activeRecord.id, { invalidated_at: nowIso });
    const err = new Error('Maximum verification attempts exceeded. Please request a new code.');
    err.status = 429;
    throw err;
  }

  const candidateHash = hashOtp({
    otp: cleanOtp,
    salt: activeRecord.otp_salt,
    hospitalId: hospital.id,
    email: registeredEmail,
  });

  if (!timingSafeHexEqual(candidateHash, activeRecord.otp_hash)) {
    const nextAttempts = Number(activeRecord.attempt_count || 0) + 1;
    const exhausted = nextAttempts >= maxAttempts;
    await updateById('hospital_email_otps', activeRecord.id, {
      attempt_count: nextAttempts,
      ...(exhausted ? { invalidated_at: nowIso } : {}),
    });

    const err = new Error(
      exhausted
        ? 'Invalid verification code. Maximum attempts reached; please request a new code.'
        : `Invalid verification code. ${maxAttempts - nextAttempts} attempt(s) remaining.`
    );
    err.status = exhausted ? 429 : 400;
    throw err;
  }

  // Mark consumed so OTP cannot be reused
  await updateById('hospital_email_otps', activeRecord.id, { consumed_at: nowIso });
  // Ensure any stale unconsumed records are invalidated
  await updateRows(
    'hospital_email_otps',
    { hospital_id: hospital.id, consumed_at: null, invalidated_at: null },
    { invalidated_at: nowIso }
  ).catch(() => {});

  const patch = {
    email_verified: true,
    updated_at: nowIso,
  };

  // Move PENDING -> UNDER_REVIEW only if docs were already uploaded, never VERIFIED (Superadmin required)
  if (hospital.verification_status === 'PENDING') {
    const docs = await selectRows('hospital_documents', { filters: { hospital_id: hospital.id }, limit: 1 });
    if (docs.length > 0) {
      patch.verification_status = 'UNDER_REVIEW';
    }
  }

  const updatedHospital = await updateById('hospitals', hospital.id, patch);

  await recordAuditLogEntry({
    actorUserId: adminUserId || hospital.admin_user_id,
    actorRole: 'HOSPITAL_ADMIN',
    action: 'HOSPITAL_EMAIL_OTP_VERIFIED',
    entityType: 'hospital',
    entityId: hospital.id,
    newValue: { email_verified: true, email: maskEmail(registeredEmail), provider: resolveEmailProvider() },
    reason: 'Hospital email verified via single-use OTP (confirms email control only; Superadmin review still required).',
  });

  return {
    verified: true,
    hospital: updatedHospital || { ...hospital, ...patch },
    notice:
      'Hospital email address verified successfully. Your hospital registration remains pending until Superadmin review and approval.',
  };
}
