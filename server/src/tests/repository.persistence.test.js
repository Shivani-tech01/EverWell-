import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testStorePath = path.join(os.tmpdir(), `everwell-repo-${process.pid}-${Date.now()}.json`);
process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'true';
process.env.EVERWELL_DEMO_STORE_PATH = testStorePath;

const { env } = await import('../config/env.js');
const { default: app } = await import('../server.js');
const { getStore, persistStore, resetDemoStore, reloadDemoStoreFromDisk } = await import('../services/store.js');
const { seedDesignatedSuperadminForTest } = await import('./helpers/testSuperadmin.js');

async function startServer() {
  return new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
}

function makeApiClient(port) {
  const baseUrl = `http://127.0.0.1:${port}/api`;
  return async function api(path, { method = 'GET', token, body } = {}) {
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
  };
}

let server1 = null;
let server2 = null;

try {
  resetDemoStore();
  const designatedSa = await seedDesignatedSuperadminForTest({ env, getStore, persistStore });
  server1 = await startServer();
  const api1 = makeApiClient(server1.address().port);

  async function login(api, email, password = 'EverwellDemo@2026') {
    const res = await api('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    assert.equal(res.status, 200, `Login failed for ${email}`);
    return res.data;
  }

  const arjun = await login(api1, 'arjun.verma@everwell.demo');
  const sunita = await login(api1, 'sunita.sharma@everwell.demo');
  const drAnanya = await login(api1, 'dr.ananya@everwell.demo');
  const sahayadri = await login(api1, 'admin@sahayadri.demo');
  const superadmin = await login(api1, designatedSa.email, designatedSa.password);

  console.log('R1. Strict 4-portal RBAC boundary matrix...');
  assert.equal((await api1('/doctor/dashboard', { token: arjun.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: arjun.token })).status, 403);
  assert.equal((await api1('/superadmin/overview', { token: arjun.token })).status, 403);

  assert.equal((await api1('/patient/dashboard', { token: drAnanya.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: drAnanya.token })).status, 403);
  assert.equal((await api1('/superadmin/overview', { token: drAnanya.token })).status, 403);

  assert.equal((await api1('/patient/dashboard', { token: sahayadri.token })).status, 403);
  assert.equal((await api1('/doctor/dashboard', { token: sahayadri.token })).status, 403);
  assert.equal((await api1('/superadmin/overview', { token: sahayadri.token })).status, 403);

  assert.equal((await api1('/patient/dashboard', { token: superadmin.token })).status, 403);
  assert.equal((await api1('/doctor/dashboard', { token: superadmin.token })).status, 403);
  assert.equal((await api1('/hospital/dashboard', { token: superadmin.token })).status, 403);

  console.log('R2. Cross-patient unauthorized access isolation...');
  // Arjun cannot touch Sunita's task, caregiver, or approved document
  assert.equal(
    (await api1('/patient/tasks/task-0007', { method: 'PATCH', token: arjun.token, body: { status: 'COMPLETED' } }))
      .status,
    404
  );
  assert.equal(
    (
      await api1('/patient/tasks/task-0007/handover', {
        method: 'POST',
        token: arjun.token,
        body: { target_caregiver_id: 'c0000000-0000-4000-8000-000000000001', reason: 'Unauthorized' },
      })
    ).status,
    404
  );
  assert.equal(
    (await api1('/patient/caregivers/c0000000-0000-4000-8000-000000000003', { method: 'DELETE', token: arjun.token }))
      .status,
    404
  );
  assert.equal(
    (await api1('/documents/80000000-0000-4000-8000-000000000002/signed-url?type=medical', { token: arjun.token }))
      .status,
    403
  );

  console.log('R3. CRUD mutations across Patient, Doctor, Hospital, and Superadmin portals...');
  // Patient check-in + measurement + caregiver + notification read
  const checkinRes = await api1('/patient/checkins', {
    method: 'POST',
    token: arjun.token,
    body: { mood_rating: 5, pain_level: 1, energy_level: 5, symptom_notes: 'PersistCheckinMarker2026' },
  });
  assert.equal(checkinRes.status, 201);

  const measureRes = await api1('/patient/measurements', {
    method: 'POST',
    token: arjun.token,
    body: { metric_type: 'SPO2', value_primary: 98, unit: '%', notes: 'PersistSpO2Marker' },
  });
  assert.equal(measureRes.status, 201);

  const cgRes = await api1('/patient/caregivers', {
    method: 'POST',
    token: arjun.token,
    body: { caregiver_name: 'Anil Verma', caregiver_email: 'anil@family.demo', relationship: 'Cousin' },
  });
  assert.equal(cgRes.status, 201);

  const notifRead = await api1('/notifications/notif-0001/read', { method: 'PATCH', token: arjun.token });
  assert.equal(notifRead.status, 200);
  assert.equal(notifRead.data.notification.is_read, true);

  // Doctor edits & approves Rohan Iyer's draft plan (verifies version increment avoids UNIQUE collision)
  const rohanPlanId = '90000000-0000-4000-8000-000000000003';
  const editRes = await api1(`/doctor/recovery-plans/${rohanPlanId}`, {
    method: 'PUT',
    token: drAnanya.token,
    body: {
      title: 'Post-Pneumonia Approved Plan v2',
      change_reason: 'Adjusted inhaler instructions prior to approval',
    },
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.plan.current_version, 2);

  const approveRes = await api1(`/doctor/recovery-plans/${rohanPlanId}/approve`, {
    method: 'POST',
    token: drAnanya.token,
    body: { approval_notes: 'Explicit physician approval for persistence test' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.plan.status, 'ACTIVE');
  assert.equal(approveRes.data.plan.current_version, 3);

  const aptRes = await api1(`/doctor/patients/${arjun.context.patient.id}/appointments`, {
    method: 'POST',
    token: drAnanya.token,
    body: {
      title: 'Persistence Follow-Up Visit',
      scheduled_at: new Date(Date.now() + 5 * 86400000).toISOString(),
    },
  });
  assert.equal(aptRes.status, 201);

  // Hospital updates facility profile
  const hospPatch = await api1('/hospital/profile', {
    method: 'PATCH',
    token: sahayadri.token,
    body: { pincode: '411099' },
  });
  assert.equal(hospPatch.status, 200);

  // Superadmin updates Narmada Care status -> NEEDS_MORE_INFORMATION -> VERIFIED
  const narmadaId = '50000000-0000-4000-8000-000000000002';
  const saNeedInfo = await api1(`/superadmin/hospitals/${narmadaId}/decision`, {
    method: 'POST',
    token: superadmin.token,
    body: { decision: 'NEEDS_MORE_INFORMATION', notes: 'Need updated NABH certificate scan.' },
  });
  assert.equal(saNeedInfo.status, 200);

  const saApprove = await api1(`/superadmin/hospitals/${narmadaId}/decision`, {
    method: 'POST',
    token: superadmin.token,
    body: { decision: 'VERIFIED', notes: 'PersistSuperadminApprovalMarker' },
  });
  assert.equal(saApprove.status, 200);

  console.log('R4. Simulating server restart (closing server + reloading store from disk)...');
  await new Promise((resolve) => server1.close(resolve));
  server1 = null;
  reloadDemoStoreFromDisk();

  server2 = await startServer();
  const api2 = makeApiClient(server2.address().port);

  // Verify all mutations persisted across server restart
  const patDashAfter = await api2('/patient/dashboard', { token: arjun.token });
  assert.equal(patDashAfter.status, 200);
  assert.ok(
    patDashAfter.data.checkins.some((c) => c.symptom_notes === 'PersistCheckinMarker2026'),
    'Check-in must persist after server restart'
  );
  assert.ok(
    patDashAfter.data.measurements.some((m) => m.notes === 'PersistSpO2Marker'),
    'Health measurement must persist after server restart'
  );
  assert.ok(
    patDashAfter.data.caregivers.some((c) => c.caregiver_email === 'anil@family.demo'),
    'Caregiver must persist after server restart'
  );
  assert.ok(
    patDashAfter.data.appointments.some((a) => a.title === 'Persistence Follow-Up Visit'),
    'Scheduled appointment must persist after server restart'
  );

  // Rohan Iyer now sees his doctor-approved plan after restart
  const rohan = await login(api2, 'rohan.iyer@everwell.demo');
  const rohanDash = await api2('/patient/dashboard', { token: rohan.token });
  assert.equal(rohanDash.data.activePlans.length, 1);
  assert.equal(rohanDash.data.activePlans[0].title, 'Post-Pneumonia Approved Plan v2');

  // Hospital update persisted
  const hospDashAfter = await api2('/hospital/dashboard', { token: sahayadri.token });
  assert.equal(hospDashAfter.data.hospital.pincode, '411099');

  // Superadmin decision & audit logs persisted
  const saOverviewAfter = await api2('/superadmin/overview', { token: superadmin.token });
  const narmadaAfter = saOverviewAfter.data.hospitals.find((h) => h.id === narmadaId);
  assert.equal(narmadaAfter.verification_status, 'VERIFIED');
  assert.ok(narmadaAfter.verification_history.some((v) => v.decision_notes === 'PersistSuperadminApprovalMarker'));

  const auditRes = await api2('/superadmin/audit-logs?page=1&entity_type=hospital', { token: superadmin.token });
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.data.items.some((a) => a.reason === 'PersistSuperadminApprovalMarker'));

  console.log('\nALL REPOSITORY CRUD, RESTART PERSISTENCE & 4-PORTAL RBAC TESTS PASSED!');
} finally {
  if (server1) server1.close();
  if (server2) server2.close();
  fs.rmSync(testStorePath, { force: true });
}
