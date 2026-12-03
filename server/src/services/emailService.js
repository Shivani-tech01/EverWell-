import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const SUPPORTED_EMAIL_PROVIDERS = new Set(['auto', 'smtp', 'resend', 'test']);

const testOutbox = [];
let customTestTransport = null;
let smtpTransporterFactory = null;

export function setTestEmailTransport(handler) {
  customTestTransport = typeof handler === 'function' ? handler : null;
}

export function setSmtpTransporterFactory(factory) {
  smtpTransporterFactory = typeof factory === 'function' ? factory : null;
  cachedSmtpTransporter = null;
  cachedSmtpSignature = '';
}

export function getCapturedTestEmails() {
  return [...testOutbox];
}

export function getLastCapturedTestEmail(toEmail = null) {
  if (!toEmail) return testOutbox[testOutbox.length - 1] || null;
  const normalized = String(toEmail).toLowerCase().trim();
  for (let i = testOutbox.length - 1; i >= 0; i -= 1) {
    if (String(testOutbox[i].to).toLowerCase().trim() === normalized) {
      return testOutbox[i];
    }
  }
  return null;
}

export function clearCapturedTestEmails() {
  testOutbox.length = 0;
}

export function maskEmail(email = '') {
  const clean = String(email || '').trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 1) return clean ? '***' : '';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function extractAddressFromHeader(fromValue = '') {
  const raw = String(fromValue || '').trim();
  const bracket = raw.match(/<([^>]+)>/);
  return (bracket ? bracket[1] : raw).trim().toLowerCase();
}

function isValidEmailFrom(fromValue = '', { allowLocalPlaceholder = false } = {}) {
  const addr = extractAddressFromHeader(fromValue);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return false;
  if (!allowLocalPlaceholder && addr.endsWith('.local')) return false;
  return true;
}

function hasAnySmtpInput() {
  return Boolean(env.smtpHost || env.smtpUser || env.smtpPass);
}

function getSmtpMissingFields() {
  const missing = [];
  if (!env.smtpHost) missing.push('SMTP_HOST');
  if (!Number.isInteger(env.smtpPort) || env.smtpPort < 1 || env.smtpPort > 65535) missing.push('SMTP_PORT');
  if (!env.smtpUser) missing.push('SMTP_USER');
  if (!env.smtpPass) missing.push('SMTP_PASS');
  if (!isValidEmailFrom(env.emailFrom, { allowLocalPlaceholder: false })) missing.push('EMAIL_FROM');
  return missing;
}

function getResendMissingFields() {
  const missing = [];
  if (!env.resendApiKey) missing.push('RESEND_API_KEY');
  if (!isValidEmailFrom(env.emailFrom, { allowLocalPlaceholder: false })) missing.push('EMAIL_FROM');
  return missing;
}

export function getEmailConfigDiagnostics() {
  if (customTestTransport || env.emailProvider === 'test') {
    return { valid: true, provider: 'test', missingEnvVars: [], message: null };
  }

  if (!SUPPORTED_EMAIL_PROVIDERS.has(env.emailProvider)) {
    return {
      valid: false,
      provider: 'unconfigured',
      missingEnvVars: ['EMAIL_PROVIDER'],
      message: `Unsupported EMAIL_PROVIDER "${env.emailProvider}". Supported values are: auto, smtp, resend, test.`,
    };
  }

  if (env.emailProvider === 'resend') {
    const missing = getResendMissingFields();
    if (missing.length > 0) {
      return {
        valid: false,
        provider: 'unconfigured',
        missingEnvVars: missing,
        message: `Resend email configuration incomplete. Set ${missing.join(', ')} (EMAIL_FROM must use a verified non-.local domain).`,
      };
    }
    return { valid: true, provider: 'resend', missingEnvVars: [], message: null };
  }

  if (env.emailProvider === 'smtp') {
    const missing = getSmtpMissingFields();
    if (missing.length > 0) {
      return {
        valid: false,
        provider: 'unconfigured',
        missingEnvVars: missing,
        message: `SMTP email configuration incomplete. Set ${missing.join(', ')} (EMAIL_FROM must use a valid non-.local sender address).`,
      };
    }
    return { valid: true, provider: 'smtp', missingEnvVars: [], message: null };
  }

  // EMAIL_PROVIDER === 'auto'
  if (env.resendApiKey) {
    const missing = getResendMissingFields();
    if (missing.length === 0) {
      return { valid: true, provider: 'resend', missingEnvVars: [], message: null };
    }
    return {
      valid: false,
      provider: 'unconfigured',
      missingEnvVars: missing,
      message: `RESEND_API_KEY is set, but ${missing.join(', ')} is missing or uses an invalid/.local EMAIL_FROM address.`,
    };
  }

  if (hasAnySmtpInput()) {
    const missing = getSmtpMissingFields();
    if (missing.length === 0) {
      return { valid: true, provider: 'smtp', missingEnvVars: [], message: null };
    }
    return {
      valid: false,
      provider: 'unconfigured',
      missingEnvVars: missing,
      message: `Partial SMTP configuration detected. Missing or invalid: ${missing.join(', ')}.`,
    };
  }

  if (env.demoMode) {
    return { valid: true, provider: 'test', missingEnvVars: [], message: null };
  }

  return {
    valid: false,
    provider: 'unconfigured',
    missingEnvVars: ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM'],
    message:
      'Email delivery provider is not configured for LIVE mode. Set SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM) or Resend (RESEND_API_KEY, EMAIL_FROM).',
  };
}

export function resolveEmailProvider() {
  return getEmailConfigDiagnostics().provider;
}

export function isEmailDeliveryConfigured() {
  return getEmailConfigDiagnostics().valid;
}

export function getEmailIntegrationStatus() {
  const diag = getEmailConfigDiagnostics();
  return {
    configured: diag.valid,
    provider: diag.provider,
    realEmailConfigured: diag.provider === 'smtp' || diag.provider === 'resend',
    fromConfigured: isValidEmailFrom(env.emailFrom, { allowLocalPlaceholder: env.demoMode || diag.provider === 'test' }),
    ...(diag.valid ? {} : { missingEnvVars: diag.missingEnvVars, error: diag.message }),
  };
}

let cachedSmtpTransporter = null;
let cachedSmtpSignature = '';

function getSmtpTransporter() {
  if (smtpTransporterFactory) {
    return smtpTransporterFactory({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
  }

  const sig = `${env.smtpHost}:${env.smtpPort}:${env.smtpSecure}:${env.smtpUser}`;
  if (cachedSmtpTransporter && cachedSmtpSignature === sig) {
    return cachedSmtpTransporter;
  }
  cachedSmtpTransporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  cachedSmtpSignature = sig;
  return cachedSmtpTransporter;
}

export async function sendEmail({ to, subject, text, html }) {
  const recipient = String(to || '').toLowerCase().trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    const err = new Error('Invalid recipient email address.');
    err.status = 400;
    throw err;
  }

  const diag = getEmailConfigDiagnostics();
  if (!diag.valid) {
    const err = new Error(diag.message);
    err.status = 503;
    err.missingEnvVars = diag.missingEnvVars;
    throw err;
  }

  const provider = diag.provider;

  if (provider === 'test') {
    const message = {
      id: `test-mail-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      from: env.emailFrom,
      to: recipient,
      subject,
      text,
      html,
      sentAt: new Date().toISOString(),
    };
    if (customTestTransport) {
      await customTestTransport(message);
    }
    testOutbox.push(message);
    if (testOutbox.length > 100) testOutbox.shift();
    return { provider: 'test', messageId: message.id };
  }

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [recipient],
        subject,
        text,
        html,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(payload?.message || `Email delivery failed (${res.status}).`);
      err.status = 502;
      throw err;
    }
    return { provider: 'resend', messageId: payload?.id || null };
  }

  const transporter = getSmtpTransporter();
  try {
    const info = await transporter.sendMail({
      from: env.emailFrom,
      to: recipient,
      subject,
      text,
      html,
    });
    return { provider: 'smtp', messageId: info?.messageId || null };
  } catch (smtpErr) {
    const err = new Error(`SMTP email delivery failed: ${smtpErr.message}`);
    err.status = 502;
    throw err;
  }
}

export async function sendHospitalVerificationOtp({ to, hospitalName, otp, expiresMinutes }) {
  const safeName = String(hospitalName || 'Hospital Facility').replace(/[<>]/g, '');
  const subject = `Everwell Hospital Email Verification Code (${expiresMinutes} min expiry)`;
  const text = [
    `Hello ${safeName},`,
    '',
    `Your Everwell hospital email verification code is: ${otp}`,
    '',
    `This code expires in ${expiresMinutes} minutes and can only be used once.`,
    'Note: Email verification confirms control of your hospital email address only. Superadmin manual verification is still required before clinical activation.',
    '',
    'If you did not request this code, please ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
      <h2 style="color: #102442; margin-bottom: 8px;">EVERWELL Hospital Email Verification</h2>
      <p style="font-size: 14px; line-height: 1.5;">Hello <strong>${safeName}</strong>,</p>
      <p style="font-size: 14px; line-height: 1.5;">
        Enter the one-time verification code below to confirm control of your hospital email address:
      </p>
      <div style="margin: 20px 0; padding: 16px; background: #f1f5f9; border-radius: 8px; text-align: center;">
        <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #102442;">${otp}</span>
      </div>
      <p style="font-size: 13px; color: #475569; line-height: 1.5;">
        This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used once.
      </p>
      <p style="font-size: 12px; color: #64748b; line-height: 1.5;">
        Hospital onboarding remains pending until Everwell Superadmin manually reviews your registration documents and approves your facility.
      </p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}
