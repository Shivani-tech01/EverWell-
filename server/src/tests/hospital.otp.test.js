import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testStorePath = path.join(os.tmpdir(), `everwell-otp-${process.pid}-${Date.now()}.json`);
process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'true';
process.env.EVERWELL_DEMO_STORE_PATH = testStorePath;

const { default: app } = await import('../server.js');
const { env } = await import('../config/env.js');
const { getStore, resetDemoStore, persistStore } = await import('../services/store.js');
const {
  getLastCapturedTestEmail,
  clearCapturedTestEmails,
  setTestEmailTransport,
  setSmtpTransporterFactory,
  getEmailConfigDiagnostics,
  sendEmail,
  resolveEmailProvider,
} = await import('../services/emailService.js');
const { seedDesignatedSuperadminForTest } = await import('./helpers/testSuperadmin.js');

const server = await new Promise((resolve) => {
  const s = app.listen(0, () => resolve(s));
});
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/api`;

async function api(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function extractOtp(emailMsg) {
  const m = String(emailMsg?.text || '').match(/\b(\d{6})\b/);
  assert.ok(m, 'Verification email must contain a 6-digit OTP');
  return m[1];
}

try {
  resetDemoStore();
  clearCapturedTestEmails();

  console.log('O1. Hospital registration issues hashed OTP via email without exposing code in response/logs...');
  const reg = await api('/auth/register', {
    method: 'POST',
    body: {
      email: 'verify.otp@cityclinic.demo',
      password: 'Password123!',
      full_name: 'Dr. Kavya Deshpande',
      phone: '+91-9800012345',
      role: 'HOSPITAL_ADMIN',
      hospital_name: 'City Care Specialty Clinic',
      hospital_registration_number: 'MH-OTP-2026-01',
      city: 'Pune',
      state: 'Maharashtra',
    },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.otpDispatch?.sent, true);
  assert.equal(reg.data.context.hospital.email_verified, false);
  assert.equal(reg.data.context.hospital.verification_status, 'PENDING');

  const hospitalId = reg.data.context.hospital.id;
  const hospToken = reg.data.token;
  const email1 = getLastCapturedTestEmail('verify.otp@cityclinic.demo');
  assert.ok(email1, 'Captured email must exist in safe test outbox');
  const otp1 = extractOtp(email1);

  assert.equal(JSON.stringify(reg.data).includes(otp1), false, 'API response must never leak raw OTP');
  const otpRows = getStore().hospital_email_otps.filter((r) => r.hospital_id === hospitalId);
  assert.equal(otpRows.length, 1);
  assert.notEqual(otpRows[0].otp_hash, otp1, 'OTP must be hashed in storage');
  assert.ok(otpRows[0].otp_salt, 'OTP row must store per-record salt');
  const auditDump = JSON.stringify(getStore().audit_logs);
  assert.equal(auditDump.includes(otp1), false, 'Audit logs must never contain raw OTP');

  console.log('O2. Reject different email, hardcoded 123456 bypass, and enforce resend cooldown...');
  const diffEmailReq = await api('/hospital/email-otp/request', {
    method: 'POST',
    token: hospToken,
    body: { email: 'other@attacker.demo' },
  });
  assert.equal(diffEmailReq.status, 403);

  const diffEmailVerify = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: otp1, email: 'other@attacker.demo' },
  });
  assert.equal(diffEmailVerify.status, 403);

  const cooldownReq = await api('/hospital/email-otp/request', {
    method: 'POST',
    token: hospToken,
    body: {},
  });
  assert.equal(cooldownReq.status, 429);

  if (otp1 !== '123456') {
    const legacyBypass = await api('/hospital/verify-contact', {
      method: 'POST',
      token: hospToken,
      body: { channel: 'both', otpCode: '123456' },
    });
    assert.equal(legacyBypass.status, 400);
    assert.equal(getStore().hospitals.find((h) => h.id === hospitalId).email_verified, false);
  }

  console.log('O3. Enforce max wrong attempts & invalidate prior OTP when re-requested...');
  // Rewind created_at of otp1 to simulate cooldown elapsed, then request otp2
  otpRows[0].created_at = new Date(Date.now() - 120 * 1000).toISOString();
  persistStore();

  const req2 = await api('/hospital/email-otp/request', {
    method: 'POST',
    token: hospToken,
    body: {},
  });
  assert.equal(req2.status, 200);
  const email2 = getLastCapturedTestEmail('verify.otp@cityclinic.demo');
  const otp2 = extractOtp(email2);

  let wrongAttemptsSoFar = 0;
  // Old OTP must be invalidated when new OTP was issued (if different code)
  if (otp1 !== otp2) {
    const useOld = await api('/hospital/email-otp/verify', {
      method: 'POST',
      token: hospToken,
      body: { otp: otp1 },
    });
    assert.equal(useOld.status, 400);
    wrongAttemptsSoFar += 1;
  }

  const wrongOtp = otp2 === '000000' ? '999999' : '000000';
  while (wrongAttemptsSoFar < 4) {
    const badAttempt = await api('/hospital/email-otp/verify', {
      method: 'POST',
      token: hospToken,
      body: { otp: wrongOtp },
    });
    assert.equal(badAttempt.status, 400);
    wrongAttemptsSoFar += 1;
  }
  const fifthBad = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: wrongOtp },
  });
  assert.equal(fifthBad.status, 429);

  // Even the real otp2 is now locked out after 5 wrong attempts
  const afterLockout = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: otp2 },
  });
  assert.equal(afterLockout.status, 400);

  console.log('O4. Reject expired OTP, accept valid OTP once, block replay & reset on email change...');
  // Issue otp3 after cooldown, test expiration
  const latestBefore3 = getStore().hospital_email_otps.find((r) => r.hospital_id === hospitalId && !r.invalidated_at);
  assert.equal(latestBefore3, undefined);
  getStore()
    .hospital_email_otps.filter((r) => r.hospital_id === hospitalId)
    .forEach((r) => {
      r.created_at = new Date(Date.now() - 120 * 1000).toISOString();
    });
  persistStore();

  const req3 = await api('/hospital/email-otp/request', {
    method: 'POST',
    token: hospToken,
    body: {},
  });
  assert.equal(req3.status, 200);
  const otp3 = extractOtp(getLastCapturedTestEmail('verify.otp@cityclinic.demo'));
  const row3 = getStore().hospital_email_otps.find((r) => r.hospital_id === hospitalId && !r.invalidated_at);
  row3.expires_at = new Date(Date.now() - 1000).toISOString();
  persistStore();

  const expiredRes = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: otp3 },
  });
  assert.equal(expiredRes.status, 400);
  assert.match(expiredRes.data.error, /expired/i);

  // Issue otp4 cleanly & verify
  getStore()
    .hospital_email_otps.filter((r) => r.hospital_id === hospitalId)
    .forEach((r) => {
      r.created_at = new Date(Date.now() - 120 * 1000).toISOString();
    });
  persistStore();

  const req4 = await api('/hospital/email-otp/request', {
    method: 'POST',
    token: hospToken,
    body: {},
  });
  assert.equal(req4.status, 200);
  const otp4 = extractOtp(getLastCapturedTestEmail('verify.otp@cityclinic.demo'));

  const okRes = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: otp4 },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.data.emailVerified || okRes.data.verified, true);
  assert.equal(okRes.data.hospital.email_verified, true);
  assert.equal(okRes.data.hospital.verification_status, 'PENDING');

  // Replay attempt must fail
  const replayRes = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: otp4 },
  });
  assert.equal(replayRes.status, 400);

  // Changing contact_email resets email_verified to false
  const changeEmailRes = await api('/hospital/profile', {
    method: 'PATCH',
    token: hospToken,
    body: { contact_email: 'new.admin@cityclinic.demo' },
  });
  assert.equal(changeEmailRes.status, 200);
  assert.equal(changeEmailRes.data.hospital.email_verified, false);

  console.log('O5. Safe email provider integration checks (SMTP, Resend mock, env validation & log secrecy)...');
  const origProvider = env.emailProvider;
  const origDemo = env.demoMode;
  const origResendKey = env.resendApiKey;
  const origEmailFrom = env.emailFrom;
  const origSmtpHost = env.smtpHost;
  const origSmtpPort = env.smtpPort;
  const origSmtpUser = env.smtpUser;
  const origSmtpPass = env.smtpPass;
  const origFetch = globalThis.fetch;
  const capturedLogs = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;

  try {
    // 5a. Unconfigured live mode fails closed with helpful env list
    env.emailProvider = 'auto';
    env.demoMode = false;
    env.resendApiKey = '';
    env.smtpHost = '';
    env.smtpUser = '';
    env.smtpPass = '';
    assert.equal(resolveEmailProvider(), 'unconfigured');
    const unconfDiag = getEmailConfigDiagnostics();
    assert.equal(unconfDiag.valid, false);
    assert.ok(unconfDiag.missingEnvVars.includes('SMTP_HOST'));
    await assert.rejects(
      () => sendEmail({ to: 'doc@hospital.org', subject: 'Test', text: 'Test' }),
      (err) => err.status === 503 && /SMTP_HOST/i.test(err.message)
    );

    // 5b. Unsupported EMAIL_PROVIDER produces clear diagnostic error
    env.emailProvider = 'unknown_provider';
    const badProviderDiag = getEmailConfigDiagnostics();
    assert.equal(badProviderDiag.valid, false);
    assert.match(badProviderDiag.message, /Unsupported EMAIL_PROVIDER/i);

    // 5c. Partial SMTP config lists exact missing/invalid variables
    env.emailProvider = 'smtp';
    env.smtpHost = 'smtp.example.org';
    env.smtpPort = 587;
    env.smtpUser = 'mailer@example.org';
    env.smtpPass = '';
    env.emailFrom = 'Everwell <no-reply@everwell.local>';
    const partialSmtpDiag = getEmailConfigDiagnostics();
    assert.equal(partialSmtpDiag.valid, false);
    assert.ok(partialSmtpDiag.missingEnvVars.includes('SMTP_PASS'));
    assert.ok(partialSmtpDiag.missingEnvVars.includes('EMAIL_FROM'));

    // 5d. Complete SMTP config invokes nodemailer transport cleanly & maps SMTP error -> 502
    env.smtpPass = 'app-secret-pass';
    env.emailFrom = 'Everwell Verification <verify@everwell.test>';
    let sentSmtpMail = null;
    setSmtpTransporterFactory((cfg) => ({
      sendMail: async (mail) => {
        sentSmtpMail = { cfg, mail };
        return { messageId: '<smtp-msg-1@everwell.test>' };
      },
    }));
    const smtpRes = await sendEmail({
      to: 'admin@clinic.org',
      subject: 'SMTP OTP Test',
      text: 'Your code is 445566',
      html: '<p>445566</p>',
    });
    assert.equal(smtpRes.provider, 'smtp');
    assert.equal(smtpRes.messageId, '<smtp-msg-1@everwell.test>');
    assert.equal(sentSmtpMail.cfg.host, 'smtp.example.org');
    assert.equal(sentSmtpMail.mail.to, 'admin@clinic.org');

    setSmtpTransporterFactory(() => ({
      sendMail: async () => {
        throw new Error('535 Authentication failed');
      },
    }));
    await assert.rejects(
      () => sendEmail({ to: 'admin@clinic.org', subject: 'Fail', text: 'Fail' }),
      (err) => err.status === 502 && /SMTP email delivery failed/i.test(err.message)
    );
    setSmtpTransporterFactory(null);

    // 5e. Mock Resend API call
    env.emailProvider = 'resend';
    env.resendApiKey = 're_test_mock_key';
    env.emailFrom = 'Everwell Verification <verify@everwell.test>';
    let capturedResendReq = null;
    globalThis.fetch = async (url, init) => {
      capturedResendReq = { url, method: init.method, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ id: 'mock-resend-id-1' }), { status: 200 });
    };
    const resendRes = await sendEmail({
      to: 'hospital@clinic.org',
      subject: 'OTP Verification',
      text: 'Code: 654321',
      html: '<p>654321</p>',
    });
    assert.equal(resendRes.provider, 'resend');
    assert.equal(resendRes.messageId, 'mock-resend-id-1');
    assert.equal(capturedResendReq.url, 'https://api.resend.com/emails');
    assert.equal(capturedResendReq.body.to[0], 'hospital@clinic.org');

    // 5f. Transport failure test leaves email_verified=false and deletes unissued OTP row
    env.demoMode = true;
    env.emailProvider = 'test';
    globalThis.fetch = origFetch;
    setTestEmailTransport(async () => {
      throw new Error('Simulated SMTP outage');
    });
    getStore()
      .hospital_email_otps.filter((r) => r.hospital_id === hospitalId)
      .forEach((r) => {
        r.created_at = new Date(Date.now() - 120 * 1000).toISOString();
      });
    persistStore();
    const failDispatch = await api('/hospital/email-otp/request', {
      method: 'POST',
      token: hospToken,
      body: {},
    });
    assert.equal(failDispatch.status, 500);
    assert.equal(getStore().hospitals.find((h) => h.id === hospitalId).email_verified, false);
    setTestEmailTransport(null);

    // 5g. Verify test outbox flow NEVER logs OTP to stdout/stderr
    console.log = (...args) => capturedLogs.push(args.join(' '));
    console.warn = (...args) => capturedLogs.push(args.join(' '));
    console.error = (...args) => capturedLogs.push(args.join(' '));

    clearCapturedTestEmails();
    const silentReq = await api('/hospital/email-otp/request', {
      method: 'POST',
      token: hospToken,
      body: {},
    });
    assert.equal(silentReq.status, 200);
    const silentOtp = extractOtp(getLastCapturedTestEmail('new.admin@cityclinic.demo'));
    const silentVerify = await api('/hospital/email-otp/verify', {
      method: 'POST',
      token: hospToken,
      body: { otp: silentOtp },
    });
    assert.equal(silentVerify.status, 200);
    assert.equal(capturedLogs.join('\n').includes(silentOtp), false, 'Server logs must never contain raw OTP');

    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    setTestEmailTransport(null);
    setSmtpTransporterFactory(null);
    globalThis.fetch = origFetch;
    env.emailProvider = origProvider;
    env.demoMode = origDemo;
    env.resendApiKey = origResendKey;
    env.emailFrom = origEmailFrom;
    env.smtpHost = origSmtpHost;
    env.smtpPort = origSmtpPort;
    env.smtpUser = origSmtpUser;
    env.smtpPass = origSmtpPass;
  }

  console.log('O6. Verify new Doctor appointment update, Superadmin doctors list, Auth profile update & live-mode store guard...');
  const drLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'dr.ananya@everwell.demo', password: 'EverwellDemo@2026' },
  });
  assert.equal(drLogin.status, 200);
  const aptUpdate = await api('/doctor/appointments/apt-0001', {
    method: 'PATCH',
    token: drLogin.data.token,
    body: { status: 'COMPLETED' },
  });
  assert.equal(aptUpdate.status, 200);
  assert.equal(aptUpdate.data.appointment.status, 'COMPLETED');

  // Unassigned doctor cannot update another patient's appointment
  const drSiddharth = await api('/auth/login', {
    method: 'POST',
    body: { email: 'dr.siddharth@everwell.demo', password: 'EverwellDemo@2026' },
  });
  assert.equal(
    (
      await api('/doctor/appointments/apt-0001', {
        method: 'PATCH',
        token: drSiddharth.data.token,
        body: { status: 'CANCELLED' },
      })
    ).status,
    404
  );

  const designatedSa = await seedDesignatedSuperadminForTest({ env, getStore, persistStore });
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: designatedSa.email, password: designatedSa.password },
  });
  const saOverview = await api('/superadmin/overview', { token: saLogin.data.token });
  assert.equal(saOverview.status, 200);
  assert.ok(Array.isArray(saOverview.data.doctors) && saOverview.data.doctors.length >= 3);

  const patLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'arjun.verma@everwell.demo', password: 'EverwellDemo@2026' },
  });
  const mePatch = await api('/auth/me', {
    method: 'PATCH',
    token: patLogin.data.token,
    body: { preferred_language: 'hi', phone: '+91-9999999999' },
  });
  assert.equal(mePatch.status, 200);
  assert.equal(mePatch.data.user.preferred_language, 'hi');

  // Verify live-mode guard rejects getStore()
  const prevDemoFlag = env.demoMode;
  env.demoMode = false;
  assert.throws(() => getStore(), /disabled when running in LIVE Supabase mode/i);
  env.demoMode = prevDemoFlag;

  console.log('\nALL HOSPITAL EMAIL OTP, EMAIL PROVIDER & DASHBOARD API TESTS PASSED!');
} finally {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(testStorePath, { force: true });
}
