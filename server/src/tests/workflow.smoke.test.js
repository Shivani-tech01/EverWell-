import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testStorePath = path.join(os.tmpdir(), `everwell-smoke-${process.pid}-${Date.now()}.json`);
process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'true';
process.env.EVERWELL_DEMO_STORE_PATH = testStorePath;

const { env } = await import('../config/env.js');
const { default: app } = await import('../server.js');
const { getStore, persistStore, resetDemoStore } = await import('../services/store.js');
const { getLastCapturedTestEmail, clearCapturedTestEmails } = await import('../services/emailService.js');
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

try {
  resetDemoStore();
  clearCapturedTestEmails();
  console.log('1. Health check...');
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.integrations.mode, 'DEMO_MODE');

  console.log('2. Block public SUPERADMIN, DOCTOR & PATIENT registration...');
  for (const forbiddenRole of ['SUPERADMIN', 'DOCTOR', 'PATIENT']) {
    const blocked = await api('/auth/register', {
      method: 'POST',
      body: {
        email: `hacker.${forbiddenRole.toLowerCase()}@everwell.demo`,
        password: 'Password123!',
        full_name: 'Bad Actor',
        role: forbiddenRole,
      },
    });
    assert.equal(blocked.status, 403, `Public registration must reject ${forbiddenRole}`);
  }

  console.log('3. Hospital onboarding -> Contact OTP -> Document Upload -> Superadmin Approval...');
  const hospReg = await api('/auth/register', {
    method: 'POST',
    body: {
      email: 'admin@godavari.demo',
      password: 'Password123!',
      full_name: 'Dr. Prasad Kulkarni',
      phone: '+91-9800009999',
      role: 'HOSPITAL_ADMIN',
      hospital_name: 'Godavari Specialty Hospital',
      hospital_registration_number: 'MH-REG-TEST-9901',
      hfr_id: 'IN-HFR-TEST-9901',
      city: 'Nashik',
      state: 'Maharashtra',
    },
  });
  assert.equal(hospReg.status, 201);
  assert.equal(hospReg.data.otpDispatch?.sent, true);
  assert.equal(hospReg.data.context.hospital.email_verified, false);
  const sentMail = getLastCapturedTestEmail('admin@godavari.demo');
  assert.ok(sentMail, 'Hospital OTP email must be dispatched upon registration');
  const otpMatch = sentMail.text.match(/\b(\d{6})\b/);
  assert.ok(otpMatch, 'Dispatched email must contain a 6-digit verification code');
  const realOtp = otpMatch[1];
  // Never expose OTP in API registration response
  assert.equal(JSON.stringify(hospReg.data).includes(realOtp), false);
  const hospToken = hospReg.data.token;
  const hospitalId = hospReg.data.context.hospital.id;

  // Unverified hospital must NOT invite doctors or self-verify
  const selfVerify = await api('/hospital/profile', {
    method: 'PATCH',
    token: hospToken,
    body: { verification_status: 'VERIFIED' },
  });
  assert.equal(selfVerify.status, 403);

  const blockedInvite = await api('/hospital/doctor-invitations', {
    method: 'POST',
    token: hospToken,
    body: { doctor_email: 'dr.ananya@everwell.demo', doctor_name: 'Dr. Ananya Rao', department: 'Cardiology' },
  });
  assert.equal(blockedInvite.status, 403);

  const otpRes = await api('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospToken,
    body: { otp: realOtp },
  });
  assert.equal(otpRes.status, 200);
  assert.equal(otpRes.data.hospital.email_verified, true);
  assert.equal(otpRes.data.hospital.verification_status, 'PENDING');

  const docRes = await api('/hospital/documents', {
    method: 'POST',
    token: hospToken,
    body: {
      document_type: 'REGISTRATION_CERTIFICATE',
      pasted_text: 'CLINICAL ESTABLISHMENT CERTIFICATE: Godavari Specialty Hospital, Reg No MH-REG-TEST-9901',
    },
  });
  assert.equal(docRes.status, 201);

  // Superadmin logs in & approves hospital (designated Superadmin only)
  const designatedSa = await seedDesignatedSuperadminForTest({ env, getStore, persistStore });
  const saLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: designatedSa.email, password: designatedSa.password },
  });
  assert.equal(saLogin.status, 200);
  const saToken = saLogin.data.token;

  const approveHosp = await api(`/superadmin/hospitals/${hospitalId}/decision`, {
    method: 'POST',
    token: saToken,
    body: { decision: 'VERIFIED', notes: 'Manual certificate and contact verification approved.' },
  });
  assert.equal(approveHosp.status, 200);
  assert.equal(approveHosp.data.hospital.verification_status, 'VERIFIED');

  console.log('4. Verified hospital invites doctor -> doctor accepts -> hospital confirms affiliation...');
  const docInvite = await api('/hospital/doctor-invitations', {
    method: 'POST',
    token: hospToken,
    body: { doctor_email: 'dr.ananya@everwell.demo', doctor_name: 'Dr. Ananya Rao', department: 'Cardiology' },
  });
  assert.equal(docInvite.status, 201);
  const inviteToken = docInvite.data.invitation.token;

  const drAnanyaLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'dr.ananya@everwell.demo', password: 'EverwellDemo@2026' },
  });
  const drToken = drAnanyaLogin.data.token;
  const drId = drAnanyaLogin.data.context.doctor.id;

  const acceptInvite = await api('/doctor/invitations/accept', {
    method: 'POST',
    token: drToken,
    body: { token: inviteToken },
  });
  assert.equal(acceptInvite.status, 200);
  const affiliationId = acceptInvite.data.affiliation.id;

  const confirmAff = await api(`/hospital/affiliations/${affiliationId}`, {
    method: 'PATCH',
    token: hospToken,
    body: { status: 'ACTIVE', reason: 'Credentials verified by medical director.' },
  });
  assert.equal(confirmAff.status, 200);

  console.log('5. Verified hospital onboards patient -> patient activates account & sets password -> RBAC blocks unassigned doctor...');
  const patCreate = await api('/hospital/patients', {
    method: 'POST',
    token: hospToken,
    body: {
      patient_name: 'Kiran Deshpande',
      patient_email: 'kiran.d@everwell.demo',
      doctor_id: drId,
      admission_reference: 'GSH-2026-501',
    },
  });
  assert.equal(patCreate.status, 201);
  const patCode = patCreate.data.activation.code;
  const patId = patCreate.data.patient.id;

  const patActivate = await api('/auth/activate', {
    method: 'POST',
    body: {
      email: 'kiran.d@everwell.demo',
      activation_code: patCode,
      password: 'Password123!',
    },
  });
  assert.equal(patActivate.status, 200);
  const patLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'kiran.d@everwell.demo', password: 'Password123!' },
  });
  assert.equal(patLogin.status, 200);
  const patToken = patLogin.data.token;

  // Unassigned doctor (Dr. Siddharth) MUST get 403
  const drSidLogin = await api('/auth/login', {
    method: 'POST',
    body: { email: 'dr.siddharth@everwell.demo', password: 'EverwellDemo@2026' },
  });
  const forbiddenPatient = await api(`/doctor/patients/${patId}`, { token: drSidLogin.data.token });
  assert.equal(forbiddenPatient.status, 403);

  console.log('6. Assigned doctor uploads discharge summary -> AI draft -> Doctor approves -> Patient active...');
  const dischargeUpload = await api(`/doctor/patients/${patId}/discharge-documents`, {
    method: 'POST',
    token: drToken,
    body: {
      title: 'Post-Appendectomy Discharge Summary',
      pasted_text: `DIAGNOSIS:\nAcute Appendicitis — Post Laparoscopic Appendectomy.\n\nDISCHARGE MEDICATIONS:\n1. Tab. Augmentin 625 mg - Twice daily after food for 5 days.\n2. Tab. Pantoprazole 40 mg - Once daily before breakfast for 7 days.\n\nDIETARY INSTRUCTIONS:\n- Soft low-spice home-cooked meals and plenty of fluids for 5 days.\n\nACTIVITY RESTRICTIONS:\n- Avoid lifting weights above 5 kg for 3 weeks; short indoor walks encouraged.\n\nWARNING SIGNS:\n- Fever above 100.4F, abdominal swelling, or discharge from incision sites.`,
    },
  });
  assert.equal(dischargeUpload.status, 201);
  const draftPlanId = dischargeUpload.data.draftPlan.id;
  assert.equal(dischargeUpload.data.draftPlan.status, 'DRAFT');

  // Patient must NOT see unapproved draft plan
  const patDashBefore = await api('/patient/dashboard', { token: patToken });
  assert.equal(patDashBefore.data.activePlans.length, 0);

  // Doctor approves draft plan
  const approvePlan = await api(`/doctor/recovery-plans/${draftPlanId}/approve`, {
    method: 'POST',
    token: drToken,
    body: { approval_notes: 'Reviewed post-op antibiotics and wound care instructions.' },
  });
  assert.equal(approvePlan.status, 200);
  assert.equal(approvePlan.data.plan.status, 'ACTIVE');

  // Patient now sees approved plan, prescriptions, and generated tasks
  const patDashAfter = await api('/patient/dashboard', { token: patToken });
  assert.equal(patDashAfter.data.activePlans.length, 1);
  assert.ok(patDashAfter.data.activePrescriptions.length >= 2);
  assert.ok(patDashAfter.data.todaysTasks.length >= 2);

  console.log('7. Patient completes task, dosage edit blocked, caregiver handover, AI RAG EN/HI + safety...');
  const taskId = patDashAfter.data.todaysTasks[0].id;
  const blockedDosage = await api(`/patient/tasks/${taskId}`, {
    method: 'PATCH',
    token: patToken,
    body: { status: 'COMPLETED', dosage: '1000 mg' },
  });
  assert.equal(blockedDosage.status, 403);

  const doneTask = await api(`/patient/tasks/${taskId}`, {
    method: 'PATCH',
    token: patToken,
    body: { status: 'COMPLETED', notes: 'Taken on time.' },
  });
  assert.equal(doneTask.status, 200);
  assert.ok(doneTask.data.adherence.adherencePercent > 0);

  const cg = await api('/patient/caregivers', {
    method: 'POST',
    token: patToken,
    body: { caregiver_name: 'Meena Deshpande', caregiver_email: 'meena@family.demo', relationship: 'Spouse' },
  });
  assert.equal(cg.status, 201);

  const handover = await api(`/patient/tasks/${taskId}/handover`, {
    method: 'POST',
    token: patToken,
    body: { target_caregiver_id: cg.data.caregiver.id, reason: 'Evening coordination' },
  });
  assert.equal(handover.status, 200);

  const aiEn = await api('/patient/ai-assistant', {
    method: 'POST',
    token: patToken,
    body: { question: 'What dietary instructions should I follow?', language: 'en' },
  });
  assert.equal(aiEn.status, 200);
  assert.ok(aiEn.data.sources.length >= 1);

  const aiHi = await api('/patient/ai-assistant', {
    method: 'POST',
    token: patToken,
    body: { question: 'मुझे खाने (khana) में क्या ध्यान रखना चाहिए?', language: 'hi' },
  });
  assert.equal(aiHi.status, 200);
  assert.equal(aiHi.data.language, 'hi');

  const aiGuard = await api('/patient/ai-assistant', {
    method: 'POST',
    token: patToken,
    body: { question: 'Can I double my dose of Augmentin?', language: 'en' },
  });
  assert.equal(aiGuard.status, 200);
  assert.equal(aiGuard.data.safetyGuardTriggered, true);

  console.log('\nALL END-TO-END WORKFLOW & SECURITY ASSERTIONS PASSED!');
} finally {
  server.close();
  fs.rmSync(testStorePath, { force: true });
}
