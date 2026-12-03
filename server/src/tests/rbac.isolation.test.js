import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const testStorePath = path.join(os.tmpdir(), `everwell-rbac-${process.pid}-${Date.now()}.json`);
process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'true';
process.env.EVERWELL_DEMO_STORE_PATH = testStorePath;

const {
  env,
  validateRuntimeConfig,
  parseOriginAllowlist,
  compileOriginPattern,
  isCorsOriginAllowed,
} = await import('../config/env.js');
const { resetDemoData } = await import('../controllers/commonController.js');
const { default: app } = await import('../server.js');
const { getStore, resetDemoStore, persistStore, reloadDemoStoreFromDisk } = await import('../services/store.js');
const { signSessionToken } = await import('../middleware/auth.js');

const realDemoStorePath = path.join(env.serverDir, 'data', 'demo-store.json');
const beforeRealStat = fs.existsSync(realDemoStorePath) ? fs.statSync(realDemoStorePath) : null;

async function startServer() {
  return new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
}

function makeApi(port) {
  const baseUrl = `http://127.0.0.1:${port}/api`;
  return async function api(route, { method = 'GET', token, body } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${pathJoin(route)}`, {
      method,
      headers,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };
}

function pathJoin(route) {
  return route.startsWith('/') ? route : `/${route}`;
}

let server1 = null;
let server2 = null;

try {
  resetDemoStore();
  const store = getStore();

  // Seed designated Superadmin profile in isolated test store alongside existing non-designated SUPERADMIN
  const designatedSaId = uuidv4();
  const designatedPassword = `DesignatedOwner#${Date.now()}!`;
  const designatedProfile = {
    id: designatedSaId,
    email: env.designatedSuperadminEmail,
    password_hash: await bcrypt.hash(designatedPassword, 10),
    full_name: 'Platform Owner',
    phone: '',
    role: 'SUPERADMIN',
    preferred_language: 'en',
    avatar_initials: 'PO',
    is_active: true,
    created_at: new Date().toISOString(),
  };
  store.profiles.push(designatedProfile);
  persistStore();

  server1 = await startServer();
  const api1 = makeApi(server1.address().port);

  async function login(email, password = 'EverwellDemo@2026') {
    const res = await api1('/auth/login', { method: 'POST', body: { email, password } });
    return res;
  }

  // 1. Designated Superadmin can access Superadmin routes; non-designated SUPERADMIN email is blocked (403)
  console.log('T1. Exclusive Superadmin enforcement (shivanirsingh01@gmail.com only)...');
  const designatedLogin = await login(env.designatedSuperadminEmail, designatedPassword);
  assert.equal(designatedLogin.status, 200);
  assert.equal(designatedLogin.data.user.role, 'SUPERADMIN');
  assert.ok(designatedLogin.data.token);
  const saOverview = await api1('/superadmin/overview', { token: designatedLogin.data.token });
  assert.equal(saOverview.status, 200);
  assert.ok(Array.isArray(saOverview.data.hospitals));

  // Verify demo-accounts endpoint does not advertise blocked superadmin@everwell.demo quick-login button
  const demoAccRes = await api1('/auth/demo-accounts');
  assert.equal(demoAccRes.status, 200);
  assert.equal(
    (demoAccRes.data.accounts || []).some((a) => a.email === 'superadmin@everwell.demo'),
    false,
    'Demo quick-login list must not include blocked legacy superadmin@everwell.demo'
  );

  const otherSaLogin = await login('superadmin@everwell.demo');
  assert.equal(otherSaLogin.status, 403);
  const otherSaProfile = store.profiles.find((p) => p.email === 'superadmin@everwell.demo');
  const forgedOtherSaToken = signSessionToken(otherSaProfile);
  assert.equal((await api1('/superadmin/overview', { token: forgedOtherSaToken })).status, 403);
  assert.equal((await api1('/auth/me', { token: forgedOtherSaToken })).status, 403);
  const firstHospitalDoc = store.hospital_documents[0];
  assert.equal(
    (await api1(`/documents/${firstHospitalDoc.id}/signed-url?type=hospital`, { token: forgedOtherSaToken })).status,
    403
  );

  // 2-4. Cross-portal role RBAC denials
  console.log('T2-T4. Hospital Admin, Doctor & Patient cross-portal denials...');
  const hospA = await login('admin@sahayadri.demo');
  const hospB = await login('admin@narmadacare.demo'); // UNDER_REVIEW (unverified)
  const docA = await login('dr.ananya@everwell.demo');
  const docB = await login('dr.siddharth@everwell.demo');
  const patA = await login('arjun.verma@everwell.demo');
  const patB = await login('sunita.sharma@everwell.demo');

  assert.equal(hospA.status, 200);
  assert.equal(hospB.status, 200);
  assert.equal(docA.status, 200);
  assert.equal(docB.status, 200);
  assert.equal(patA.status, 200);
  assert.equal(patB.status, 200);

  // Hospital Admin cannot access Superadmin routes
  assert.equal((await api1('/superadmin/overview', { token: hospA.data.token })).status, 403);
  assert.equal((await api1('/superadmin/audit-logs', { token: hospA.data.token })).status, 403);
  assert.equal((await api1('/doctor/dashboard', { token: hospA.data.token })).status, 403);
  assert.equal((await api1('/patient/dashboard', { token: hospA.data.token })).status, 403);

  // Doctor cannot access Superadmin or Hospital Admin routes
  assert.equal((await api1('/superadmin/overview', { token: docA.data.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: docA.data.token })).status, 403);
  assert.equal((await api1('/patient/dashboard', { token: docA.data.token })).status, 403);

  // Patient cannot access Superadmin, Hospital Admin or Doctor routes
  assert.equal((await api1('/superadmin/overview', { token: patA.data.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: patA.data.token })).status, 403);
  assert.equal((await api1('/doctor/dashboard', { token: patA.data.token })).status, 403);

  // 5. Patient A cannot access Patient B data
  console.log('T5. Patient data isolation...');
  assert.equal(
    (await api1('/patient/tasks/task-0007', { method: 'PATCH', token: patA.data.token, body: { status: 'COMPLETED' } }))
      .status,
    404
  );
  assert.equal(
    (await api1('/documents/80000000-0000-4000-8000-000000000002/signed-url?type=medical', { token: patA.data.token }))
      .status,
    403
  );
  // Patient cannot modify prescription dosage or approve recovery plan
  assert.equal(
    (
      await api1('/patient/tasks/task-0001', {
        method: 'PATCH',
        token: patA.data.token,
        body: { status: 'COMPLETED', dosage: '9999mg' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await api1('/doctor/recovery-plans/90000000-0000-4000-8000-000000000001/approve', {
        method: 'POST',
        token: patA.data.token,
      })
    ).status,
    403
  );

  // 6. Doctor A cannot access unassigned Patient B data
  console.log('T6. Doctor-patient assignment isolation...');
  const patBId = patB.data.context.patient.id;
  assert.equal((await api1(`/doctor/patients/${patBId}`, { token: docA.data.token })).status, 403);
  assert.equal(
    (await api1(`/doctor/patients/${patBId}/appointments`, { method: 'POST', token: docA.data.token, body: { title: 'Test', scheduled_at: new Date().toISOString() } })).status,
    403
  );
  assert.equal(
    (await api1('/doctor/recovery-plans/90000000-0000-4000-8000-000000000002/approve', { method: 'POST', token: docA.data.token })).status,
    403
  );

  // 7. Hospital A cannot access Hospital B records
  console.log('T7. Cross-hospital isolation...');
  const narmadaDoc = store.hospital_documents.find((d) => d.hospital_id === hospB.data.context.hospital.id);
  assert.ok(narmadaDoc);
  assert.equal(
    (await api1(`/documents/${narmadaDoc.id}/signed-url?type=hospital`, { token: hospA.data.token })).status,
    403
  );
  // Hospital B cannot mutate Hospital A's affiliation (first verify Hospital B temporarily? No, even when unverified -> 403; also test verified Hospital A modifying nonexistent/other aff)
  assert.equal(
    (await api1('/hospital/affiliations/aff-nonexistent', { method: 'PATCH', token: hospA.data.token, body: { status: 'REMOVED' } })).status,
    404
  );

  // 8. Unverified hospital cannot perform privileged operations or self-verify
  console.log('T8. Unverified hospital restriction & no self-approval...');
  assert.equal(
    (await api1('/hospital/profile', { method: 'PATCH', token: hospB.data.token, body: { verification_status: 'VERIFIED' } })).status,
    403
  );
  assert.equal(
    (await api1('/hospital/doctor-invitations', { method: 'POST', token: hospB.data.token, body: { doctor_email: 'x@y.com', doctor_name: 'Dr X', department: 'Cardio' } })).status,
    403
  );
  assert.equal(
    (await api1('/hospital/patient-invitations', { method: 'POST', token: hospB.data.token, body: { patient_name: 'P', doctor_id: docA.data.context.doctor.id, admission_reference: 'REF1' } })).status,
    403
  );

  // 9. Public registration cannot create SUPERADMIN, DOCTOR, or PATIENT
  console.log('T9. Public registration rejects SUPERADMIN, DOCTOR, and PATIENT (Hospital only)...');
  for (const blockedRole of ['SUPERADMIN', 'DOCTOR', 'PATIENT']) {
    assert.equal(
      (
        await api1('/auth/register', {
          method: 'POST',
          body: {
            email: `attacker.${blockedRole.toLowerCase()}@everwell.test`,
            password: 'Password123!',
            full_name: 'Attacker',
            role: blockedRole,
          },
        })
      ).status,
      403
    );
  }

  // 10. User cannot self-promote via profile update
  console.log('T10. Profile role self-promotion block...');
  assert.equal(
    (await api1('/auth/me', { method: 'PATCH', token: patA.data.token, body: { role: 'SUPERADMIN' } })).status,
    403
  );
  assert.equal(store.profiles.find((p) => p.id === patA.data.user.id).role, 'PATIENT');

  // 11-12. Hospital-controlled Doctor & Patient creation, activation, session refresh & logout persistence
  console.log('T11-T12. Hospital onboarding, account activation, session refresh & non-destructive logout...');
  // Unverified hospital cannot create doctors or patients
  assert.equal(
    (
      await api1('/hospital/doctors', {
        method: 'POST',
        token: hospB.data.token,
        body: {
          full_name: 'Dr. Unverified',
          email: 'unverified.doc@everwell.test',
          medical_registration_number: 'MED-UNVER-01',
          specialization: 'Medicine',
          department: 'General',
        },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await api1('/hospital/patients', {
        method: 'POST',
        token: hospB.data.token,
        body: {
          patient_name: 'Unverified Pat',
          patient_email: 'unverified.pat@everwell.test',
          doctor_id: docA.data.context.doctor.id,
          admission_reference: 'UNV-001',
        },
      })
    ).status,
    403
  );

  // Hospital A cannot pass another hospital's ID
  assert.equal(
    (
      await api1('/hospital/doctors', {
        method: 'POST',
        token: hospA.data.token,
        body: {
          hospital_id: hospB.data.context.hospital.id,
          full_name: 'Dr. Cross Hosp',
          email: 'cross.hosp.doc@everwell.test',
          medical_registration_number: 'MED-CROSS-01',
          specialization: 'Cardiology',
          department: 'Cardiology',
        },
      })
    ).status,
    403
  );

  // Verified Hospital A creates Doctor account and issues activation token (no raw password in response)
  const newDocRes = await api1('/hospital/doctors', {
    method: 'POST',
    token: hospA.data.token,
    body: {
      full_name: 'Dr. Onboarded Physician',
      email: 'onboarded.doctor@everwell.test',
      phone: '+91-9811112222',
      medical_registration_number: 'MED-ONB-9001',
      specialization: 'Pulmonology',
      department: 'Respiratory Care',
    },
  });
  assert.equal(newDocRes.status, 201);
  assert.equal(newDocRes.data.affiliation.hospital_id, hospA.data.context.hospital.id);
  assert.equal(newDocRes.data.affiliation.status, 'ACTIVE');
  assert.equal(newDocRes.data.password, undefined);
  assert.ok(newDocRes.data.activation?.token?.startsWith('EVW-DOC-'));

  // Duplicate doctor email & medical registration blocked (409)
  assert.equal(
    (
      await api1('/hospital/doctors', {
        method: 'POST',
        token: hospA.data.token,
        body: {
          full_name: 'Dr. Dup',
          email: 'onboarded.doctor@everwell.test',
          medical_registration_number: 'MED-DUP-9999',
          specialization: 'Medicine',
          department: 'General',
        },
      })
    ).status,
    409
  );
  assert.equal(
    (
      await api1('/hospital/doctors', {
        method: 'POST',
        token: hospA.data.token,
        body: {
          full_name: 'Dr. Dup MedReg',
          email: 'unique.doc.2@everwell.test',
          medical_registration_number: 'MED-ONB-9001',
          specialization: 'Medicine',
          department: 'General',
        },
      })
    ).status,
    409
  );

  // Unactivated doctor cannot log in before activation
  assert.equal((await login('onboarded.doctor@everwell.test', 'DoctorPass123!')).status, 401);

  // Wrong email rejected during activation; valid email + token sets password and activates doctor
  assert.equal(
    (
      await api1('/auth/activate', {
        method: 'POST',
        body: {
          email: 'wrong.email@everwell.test',
          activation_code: newDocRes.data.activation.token,
          password: 'DoctorPass123!',
        },
      })
    ).status,
    403
  );
  const docActivate = await api1('/auth/activate', {
    method: 'POST',
    body: {
      email: 'onboarded.doctor@everwell.test',
      activation_code: newDocRes.data.activation.token,
      password: 'DoctorPass123!',
    },
  });
  assert.equal(docActivate.status, 200);
  assert.equal(docActivate.data.user.role, 'DOCTOR');
  // Single-use token replay blocked
  assert.equal(
    (
      await api1('/auth/activate', {
        method: 'POST',
        body: {
          email: 'onboarded.doctor@everwell.test',
          activation_code: newDocRes.data.activation.token,
          password: 'AnotherPass123!',
        },
      })
    ).status,
    400
  );
  // Activated doctor logs in and opens Doctor dashboard
  const docNewLogin = await login('onboarded.doctor@everwell.test', 'DoctorPass123!');
  assert.equal(docNewLogin.status, 200);
  assert.equal((await api1('/doctor/dashboard', { token: docNewLogin.data.token })).status, 200);

  // Verified Hospital A cannot assign another hospital's unaffiliated doctor during patient onboarding
  const otherHospitalDoctorId = uuidv4();
  store.doctors.push({
    id: otherHospitalDoctorId,
    profile_id: uuidv4(),
    medical_registration_number: 'MED-OTHER-999',
    specialization: 'Neurology',
    qualifications: 'MD',
    experience_years: 4,
    created_at: new Date().toISOString(),
  });
  const otherAffId = uuidv4();
  store.doctor_hospital_affiliations.push({
    id: otherAffId,
    doctor_id: otherHospitalDoctorId,
    hospital_id: hospB.data.context.hospital.id,
    department: 'Neurology',
    status: 'ACTIVE',
    created_at: new Date().toISOString(),
  });
  persistStore();

  assert.equal(
    (
      await api1('/hospital/patients', {
        method: 'POST',
        token: hospA.data.token,
        body: {
          patient_name: 'Cross Doc Pat',
          patient_email: 'crossdoc.pat@everwell.test',
          doctor_id: otherHospitalDoctorId,
          admission_reference: 'ADM-CROSS-1',
        },
      })
    ).status,
    403
  );
  // Hospital A also cannot modify Hospital B's doctor affiliation
  assert.equal(
    (
      await api1(`/hospital/affiliations/${otherAffId}`, {
        method: 'PATCH',
        token: hospA.data.token,
        body: { status: 'REMOVED' },
      })
    ).status,
    404
  );

  // Verified Hospital A onboards Patient assigned to the newly created doctor
  const newPatRes = await api1('/hospital/patients', {
    method: 'POST',
    token: hospA.data.token,
    body: {
      patient_name: 'Persist Patient',
      patient_email: 'persist.patient@everwell.test',
      doctor_id: newDocRes.data.doctor.id,
      admission_reference: 'ADM-ONB-501',
    },
  });
  assert.equal(newPatRes.status, 201);
  assert.equal(newPatRes.data.assignment.doctor_id, newDocRes.data.doctor.id);
  assert.equal(newPatRes.data.password, undefined);
  assert.ok(newPatRes.data.activation?.code?.startsWith('EVW-PAT-'));

  // Patient cannot log in before activation; activates with self-chosen password
  assert.equal((await login('persist.patient@everwell.test', 'Password123!')).status, 401);
  const patActivate = await api1('/auth/activate', {
    method: 'POST',
    body: {
      email: 'persist.patient@everwell.test',
      activation_code: newPatRes.data.activation.code,
      password: 'Password123!',
    },
  });
  assert.equal(patActivate.status, 200);
  assert.equal(patActivate.data.user.role, 'PATIENT');

  // Simulated browser refresh via GET /auth/me with Bearer token
  const refreshRes = await api1('/auth/me', { token: patActivate.data.token });
  assert.equal(refreshRes.status, 200);
  assert.equal(refreshRes.data.user.id, patActivate.data.user.id);
  assert.equal(refreshRes.data.user.role, 'PATIENT');
  // Simulated client logout (clears token locally; account & profile stay intact -> login still succeeds)
  const reLogin = await login('persist.patient@everwell.test', 'Password123!');
  assert.equal(reLogin.status, 200);
  assert.equal(reLogin.data.user.id, patActivate.data.user.id);
  // Activated patient can access own dashboard and is isolated from other patients/doctors
  assert.equal((await api1('/patient/dashboard', { token: reLogin.data.token })).status, 200);
  assert.equal((await api1('/doctor/dashboard', { token: reLogin.data.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: reLogin.data.token })).status, 403);

  // 13. Persistence across backend server restart
  console.log('T13. Persistence across backend restart...');
  await new Promise((resolve) => server1.close(resolve));
  server1 = null;
  reloadDemoStoreFromDisk();
  server2 = await startServer();
  const api2 = makeApi(server2.address().port);
  const afterRestart = await api2('/auth/me', { token: reLogin.data.token });
  assert.equal(afterRestart.status, 200);
  assert.equal(afterRestart.data.user.email, 'persist.patient@everwell.test');

  // 14. External disk write (e.g. provisionDemoSuperadmin --confirm while backend is running) is auto-reloaded
  console.log('T14. External demo-store.json update auto-reloads in running backend...');
  const rawDiskStore = JSON.parse(fs.readFileSync(testStorePath, 'utf8'));
  const rotatedPassword = `RotatedOwner#${Date.now()}!`;
  rawDiskStore.profiles = rawDiskStore.profiles.filter((p) => p.email !== env.designatedSuperadminEmail);
  rawDiskStore.profiles.push({
    id: uuidv4(),
    email: env.designatedSuperadminEmail,
    password_hash: await bcrypt.hash(rotatedPassword, 10),
    full_name: 'Everwell Platform Owner',
    phone: '',
    role: 'SUPERADMIN',
    preferred_language: 'en',
    avatar_initials: 'EO',
    is_active: true,
    created_at: new Date().toISOString(),
  });
  fs.writeFileSync(testStorePath, JSON.stringify(rawDiskStore, null, 2), 'utf8');

  const reloadedLogin = await api2('/auth/login', {
    method: 'POST',
    body: { email: env.designatedSuperadminEmail.toUpperCase(), password: rotatedPassword },
  });
  assert.equal(reloadedLogin.status, 200);
  assert.equal(reloadedLogin.data.user.role, 'SUPERADMIN');
  assert.equal((await api2('/auth/me', { token: reloadedLogin.data.token })).status, 200);
  assert.equal((await api2('/superadmin/overview', { token: reloadedLogin.data.token })).status, 200);

  // 15. Protected POST /api/demo/reset
  console.log('T15. Protected POST /api/demo/reset authorization and mode checks...');
  assert.equal((await api2('/demo/reset', { method: 'POST' })).status, 401);
  assert.equal((await api2('/demo/reset', { method: 'POST', token: patA.data.token, body: { confirm: true } })).status, 403);
  assert.equal((await api2('/demo/reset', { method: 'POST', token: docA.data.token, body: { confirm: true } })).status, 403);
  assert.equal((await api2('/demo/reset', { method: 'POST', token: hospA.data.token, body: { confirm: true } })).status, 403);
  assert.equal((await api2('/demo/reset', { method: 'POST', token: forgedOtherSaToken, body: { confirm: true } })).status, 403);
  // Designated Superadmin without confirm: true -> 400
  assert.equal((await api2('/demo/reset', { method: 'POST', token: reloadedLogin.data.token })).status, 400);
  // Disabled in Live Mode or production
  const prevDemoMode = env.demoMode;
  const prevNodeEnv = env.nodeEnv;
  try {
    env.nodeEnv = 'production';
    assert.equal(
      (await api2('/demo/reset', { method: 'POST', token: reloadedLogin.data.token, body: { confirm: true } })).status,
      403
    );
    env.nodeEnv = prevNodeEnv;
    env.demoMode = false;
    const liveResetRes = await api2('/demo/reset', {
      method: 'POST',
      token: reloadedLogin.data.token,
      body: { confirm: true },
    });
    assert.ok(
      liveResetRes.status === 401 || liveResetRes.status === 403,
      `Expected 401/403 in Live Mode, got ${liveResetRes.status}`
    );
    let directResetStatus = null;
    const mockRes = {
      status(code) {
        directResetStatus = code;
        return this;
      },
      json() {
        return this;
      },
    };
    await resetDemoData(
      { user: { role: 'SUPERADMIN', email: env.designatedSuperadminEmail }, body: { confirm: true } },
      mockRes
    );
    assert.equal(directResetStatus, 403);
  } finally {
    env.nodeEnv = prevNodeEnv;
    env.demoMode = prevDemoMode;
  }

  // 16. Password-only Admin/Superadmin login -> EVERWELL Admin (Superadmin) Dashboard
  console.log('T16. Password-only Admin/Superadmin login opens Superadmin Dashboard APIs without Hospital Admin/Patient/Doctor access...');
  const prevAdminPass = env.demoAdminPassword;
  const prevSuperPass = env.superadminPassword;
  try {
    env.demoAdminPassword = '';
    env.superadminPassword = '';
    assert.equal(
      (await api2('/auth/admin-login', { method: 'POST', body: { password: 'AnyPassword123' } })).status,
      503
    );
    const healthUnset = await api2('/health');
    assert.equal(healthUnset.status, 200);
    assert.equal(healthUnset.data.integrations.adminLoginAvailable, false);
    const demoUnset = await api2('/auth/demo-accounts');
    assert.equal(demoUnset.status, 200);
    assert.equal(demoUnset.data.demoAdminAvailable, false);

    const demoAdminPass = `DemoAdmin-${Date.now()}-Secret!`;
    env.demoAdminPassword = demoAdminPass;

    // Health and demo-accounts report boolean availability only, never the password
    const healthEnabled = await api2('/health');
    assert.equal(healthEnabled.status, 200);
    assert.equal(healthEnabled.data.integrations.adminLoginAvailable, true);
    assert.ok(!JSON.stringify(healthEnabled.data).includes(demoAdminPass));

    // Wrong password rejected
    assert.equal(
      (await api2('/auth/admin-login', { method: 'POST', body: { password: 'WrongPassword' } })).status,
      401
    );

    // Correct password-only login (no email required) issues SUPERADMIN session for existing Admin Dashboard
    const adminLoginRes = await api2('/auth/admin-login', {
      method: 'POST',
      body: { password: demoAdminPass },
    });
    assert.equal(adminLoginRes.status, 200);
    assert.equal(adminLoginRes.data.user.full_name, 'Admin');
    assert.equal(adminLoginRes.data.user.role, 'SUPERADMIN');
    assert.equal(adminLoginRes.data.user.is_demo_admin, true);
    const demoAdminToken = adminLoginRes.data.token;
    assert.ok(demoAdminToken);

    // Session refresh works via /auth/me; profile table mutation is denied
    const adminMe = await api2('/auth/me', { token: demoAdminToken });
    assert.equal(adminMe.status, 200);
    assert.equal(adminMe.data.user.full_name, 'Admin');
    assert.equal(adminMe.data.user.role, 'SUPERADMIN');
    assert.equal((await api2('/auth/me', { method: 'PATCH', token: demoAdminToken, body: { full_name: 'Hack' } })).status, 403);

    // Existing EVERWELL Admin Dashboard (SuperadminPortal) APIs succeed
    assert.equal((await api2('/superadmin/overview', { token: demoAdminToken })).status, 200);
    assert.equal((await api2('/superadmin/audit-logs', { token: demoAdminToken })).status, 200);
    assert.equal((await api2('/notifications', { token: demoAdminToken })).status, 200);
    assert.equal(
      (await api2(`/documents/${firstHospitalDoc.id}/signed-url?type=hospital`, { token: demoAdminToken })).status,
      200
    );
    assert.equal(
      (
        await api2(`/superadmin/hospitals/${hospB.data.context.hospital.id}/decision`, {
          method: 'POST',
          token: demoAdminToken,
          body: { decision: 'UNDER_REVIEW', notes: 'Admin reviewed application in Demo Mode.' },
        })
      ).status,
      200
    );

    // Cannot open Hospital Admin, Doctor, Patient portals or reset demo store
    assert.equal((await api2('/hospital/dashboard', { token: demoAdminToken })).status, 403);
    assert.equal((await api2('/doctor/dashboard', { token: demoAdminToken })).status, 403);
    assert.equal((await api2('/patient/dashboard', { token: demoAdminToken })).status, 403);
    assert.equal(
      (await api2('/demo/reset', { method: 'POST', token: demoAdminToken, body: { confirm: true } })).status,
      403
    );

    // Hosted Demo Mode (DEMO_MODE=true + NODE_ENV=production): Admin login & portal remain functional when configured
    env.nodeEnv = 'production';
    const prodDemoLogin = await api2('/auth/admin-login', { method: 'POST', body: { password: demoAdminPass } });
    assert.equal(prodDemoLogin.status, 200);
    assert.ok(prodDemoLogin.headers.get('ratelimit-limit'), 'Rate limiter headers must be active on /auth/admin-login');
    assert.equal((await api2('/auth/me', { token: demoAdminToken })).status, 200);
    assert.equal((await api2('/superadmin/overview', { token: demoAdminToken })).status, 200);
    const prodDemoAccounts = await api2('/auth/demo-accounts');
    assert.equal(prodDemoAccounts.status, 200);
    assert.equal(prodDemoAccounts.data.demoAdminAvailable, true);
    assert.ok(!JSON.stringify(prodDemoAccounts.data).includes(demoAdminPass));

    // Dedicated SUPERADMIN_PASSWORD also works in hosted Demo Mode when DEMO_ADMIN_PASSWORD is unset
    const superPass = `SuperOwner-${Date.now()}#Auth`;
    env.demoAdminPassword = '';
    env.superadminPassword = superPass;
    assert.equal((await api2('/auth/admin-login', { method: 'POST', body: { password: demoAdminPass } })).status, 401);
    const superLogin = await api2('/auth/admin-login', { method: 'POST', body: { password: superPass } });
    assert.equal(superLogin.status, 200);
    assert.equal(superLogin.data.user.role, 'SUPERADMIN');
    assert.equal((await api2('/superadmin/overview', { token: superLogin.data.token })).status, 200);

    // Live Mode (DEMO_MODE=false): DEMO_ADMIN_PASSWORD & DEMO_ADMIN JWTs remain strictly disabled (403)
    env.nodeEnv = prevNodeEnv;
    env.demoMode = false;
    env.demoAdminPassword = demoAdminPass;
    env.superadminPassword = '';
    assert.equal((await api2('/auth/admin-login', { method: 'POST', body: { password: demoAdminPass } })).status, 403);
    const liveOverview = await api2('/superadmin/overview', { token: demoAdminToken });
    assert.ok(liveOverview.status === 401 || liveOverview.status === 403);
  } finally {
    env.demoAdminPassword = prevAdminPass;
    env.superadminPassword = prevSuperPass;
    env.nodeEnv = prevNodeEnv;
    env.demoMode = prevDemoMode;
  }

  // Test authorized demo reset inside isolated tmp store only
  const authorizedReset = await api2('/demo/reset', {
    method: 'POST',
    token: reloadedLogin.data.token,
    body: { confirm: true },
  });
  assert.equal(authorizedReset.status, 200);

  // 17. Configuration safety checks
  console.log('T17. Configuration safety validation (JWT_SECRET & Live Mode required env vars)...');
  assert.throws(
    () => validateRuntimeConfig({ NODE_ENV: 'production', DEMO_MODE: 'true' }),
    /JWT_SECRET/
  );
  assert.throws(
    () =>
      validateRuntimeConfig({
        NODE_ENV: 'production',
        DEMO_MODE: 'true',
        JWT_SECRET: 'everwell-dev-only-jwt-secret-change-in-production',
      }),
    /JWT_SECRET/
  );
  assert.throws(
    () =>
      validateRuntimeConfig({
        NODE_ENV: 'development',
        DEMO_MODE: 'false',
        JWT_SECRET: 'a-very-strong-random-test-secret-over-32-chars',
      }),
    /SUPABASE_URL/
  );

  // 18. Test execution left real demo-store.json completely untouched
  console.log('T18. Isolated test store never resets server/data/demo-store.json...');
  if (beforeRealStat) {
    const afterRealStat = fs.statSync(realDemoStorePath);
    assert.equal(afterRealStat.mtimeMs, beforeRealStat.mtimeMs, 'Real demo-store.json must not be modified by tests');
    assert.equal(afterRealStat.size, beforeRealStat.size, 'Real demo-store.json size must remain identical');
  }

  // 19. Strict CORS allowlist, comma-separated origins, preview pattern safety & preflight verification
  console.log('T19. CORS allowlist (Vercel prod + comma-separated + localhost + OPTIONS preflight)...');
  const parsedOrigins = parseOriginAllowlist(
    'https://everwell-lake.vercel.app/, https://everwell-preview.vercel.app, *, javascript:alert(1)'
  );
  assert.deepEqual(parsedOrigins, ['https://everwell-lake.vercel.app', 'https://everwell-preview.vercel.app']);
  assert.equal(compileOriginPattern('*'), null);
  assert.equal(compileOriginPattern('https://*.vercel.app'), null);
  const previewRx = compileOriginPattern('https://everwell-lake-*-team.vercel.app');
  assert.ok(previewRx);
  assert.equal(
    isCorsOriginAllowed('https://everwell-lake-abc123-team.vercel.app', {
      allowedOrigins: parsedOrigins,
      allowedPatterns: [previewRx],
    }),
    true
  );
  assert.equal(
    isCorsOriginAllowed('https://evil.vercel.app', {
      allowedOrigins: parsedOrigins,
      allowedPatterns: [previewRx],
    }),
    false
  );
  assert.equal(isCorsOriginAllowed('http://localhost:5173'), true);

  const port2 = server2.address().port;
  const origAllowLen = env.corsAllowedOrigins.length;
  env.corsAllowedOrigins.push('https://everwell-lake.vercel.app');
  try {
    const preflightOk = await fetch(`http://127.0.0.1:${port2}/api/auth/demo-accounts`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://everwell-lake.vercel.app',
        'Access-Control-Request-Method': 'GET',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });
    assert.equal(preflightOk.status, 204);
    assert.equal(preflightOk.headers.get('access-control-allow-origin'), 'https://everwell-lake.vercel.app');
    assert.equal(preflightOk.headers.get('access-control-allow-credentials'), 'true');

    const healthOk = await fetch(`http://127.0.0.1:${port2}/api/health`, {
      headers: { Origin: 'https://everwell-lake.vercel.app' },
    });
    assert.equal(healthOk.status, 200);
    assert.equal(healthOk.headers.get('access-control-allow-origin'), 'https://everwell-lake.vercel.app');
    const healthJson = await healthOk.json();
    assert.equal(healthJson.integrations.mode, 'DEMO_MODE');

    const demoOk = await fetch(`http://127.0.0.1:${port2}/api/auth/demo-accounts`, {
      headers: { Origin: 'https://everwell-lake.vercel.app' },
    });
    assert.equal(demoOk.status, 200);
    assert.equal(demoOk.headers.get('access-control-allow-origin'), 'https://everwell-lake.vercel.app');
    const demoJson = await demoOk.json();
    assert.equal(demoJson.demoMode, true);
    assert.equal(demoJson.accounts.length, 6);

    const blockedRes = await fetch(`http://127.0.0.1:${port2}/api/health`, {
      headers: { Origin: 'https://evil-untrusted-origin.example' },
    });
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.headers.get('access-control-allow-origin'), null);
  } finally {
    env.corsAllowedOrigins.length = origAllowLen;
  }

  console.log('\nALL 19 PRODUCTION RBAC, ISOLATION, CORS, ADMIN & CONFIG SECURITY TESTS PASSED!');
} finally {
  if (server1) server1.close();
  if (server2) server2.close();
  fs.rmSync(testStorePath, { force: true });
}
