/**
 * EVERWELL — Controlled Live-Mode Supabase Integration Test Runner (FOR REVIEW ONLY)
 *
 * SAFETY GUARDS:
 * - Never included in `npm run test:api`.
 * - Refuses to run unless EVERWELL_ALLOW_LIVE_TEST=true is explicitly set.
 * - Refuses to run when NODE_ENV=production.
 * - Requires EVERWELL_TEST_SUPABASE_REF to exactly match the project ref extracted from SUPABASE_URL.
 * - Never modifies `.env` (forces DEMO_MODE=false only inside this isolated process).
 * - Tracks every created resource immediately before subsequent assertions, rolls back ONLY exact
 *   manifest-tracked IDs/paths/emails, verifies zero leftovers across every table, Storage, and Auth,
 *   and exits non-zero if any rollback step or verification fails.
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// 1. PRE-BOOT ENVIRONMENT & PROJECT SAFETY GUARDS
// ---------------------------------------------------------------------------
if (process.env.EVERWELL_ALLOW_LIVE_TEST !== 'true') {
  console.error(
    '[GUARD] Refusing to execute live Supabase integration test without EVERWELL_ALLOW_LIVE_TEST=true.'
  );
  process.exit(1);
}

if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
  console.error('[GUARD] Refusing to run live integration tests when NODE_ENV=production.');
  process.exit(1);
}

const expectedProjectRef = String(process.env.EVERWELL_TEST_SUPABASE_REF || '').trim();
if (!expectedProjectRef) {
  console.error(
    '[GUARD] EVERWELL_TEST_SUPABASE_REF is required and must match the target Supabase project ref.'
  );
  process.exit(1);
}

process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'false';
process.env.EMAIL_PROVIDER = 'test';

const { env } = await import('../config/env.js');
const { supabaseAdmin } = await import('../config/supabase.js');
const { default: app } = await import('../server.js');
const { getLastCapturedTestEmail, clearCapturedTestEmails } = await import('../services/emailService.js');

if (String(env.nodeEnv || '').toLowerCase() === 'production') {
  console.error('[GUARD] Refusing to run live integration tests when env.nodeEnv=production.');
  process.exit(1);
}

if (env.demoMode || !supabaseAdmin || !env.supabaseUrl || !env.supabaseAnonKey) {
  console.error('[GUARD] Valid live Supabase credentials (URL, anon key, service-role key) are required.');
  process.exit(1);
}

let actualProjectRef = '';
try {
  const parsedUrl = new URL(env.supabaseUrl);
  const hostMatch = parsedUrl.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
  if (parsedUrl.protocol !== 'https:' || !hostMatch) {
    throw new Error('SUPABASE_URL must be an https://<project-ref>.supabase.co origin');
  }
  actualProjectRef = hostMatch[1];
} catch (err) {
  console.error(`[GUARD] Invalid SUPABASE_URL: ${err.message}`);
  process.exit(1);
}

if (actualProjectRef !== expectedProjectRef) {
  console.error(
    '[GUARD] Supabase project reference mismatch between SUPABASE_URL and EVERWELL_TEST_SUPABASE_REF. Aborting.'
  );
  process.exit(1);
}

console.log('[GUARD] Project reference verified against EVERWELL_TEST_SUPABASE_REF (non-production mode).');

// ---------------------------------------------------------------------------
// 2. UNIQUE NAMESPACE & COMPLETE RESOURCE MANIFEST
// ---------------------------------------------------------------------------
const runTag = `lt${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`;
const password = `EverwellLiveTest#${runTag}!`;

const manifest = {
  testEmails: new Set(),
  hospitalRegNumbers: new Set(),
  doctorRegNumbers: new Set(),
  authUserIds: new Set(),
  profileIds: new Set(),
  hospitalIds: new Set(),
  hospitalEmailOtpIds: new Set(),
  doctorIds: new Set(),
  patientIds: new Set(),
  hospitalDocIds: new Set(),
  medicalDocIds: new Set(),
  planIds: new Set(),
  prescriptionIds: new Set(),
  careTaskIds: new Set(),
  appointmentIds: new Set(),
  caregiverIds: new Set(),
  checkinIds: new Set(),
  measurementIds: new Set(),
  doctorInviteIds: new Set(),
  patientInviteIds: new Set(),
  affiliationIds: new Set(),
  assignmentIds: new Set(),
  patientHospitalLinkIds: new Set(),
  trackedEntityIds: new Set(),
  medicalStoragePaths: new Set(),
  hospitalStoragePaths: new Set(),
};

function trackId(set, id) {
  if (id) {
    set.add(id);
    manifest.trackedEntityIds.add(id);
  }
}

function createUserScopedRestClient(userJwt = null) {
  const headers = userJwt ? { Authorization: `Bearer ${userJwt}` } : {};
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: { headers },
  });
}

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
    const res = await fetch(`${baseUrl}${route}`, {
      method,
      headers,
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
    });
    const text = await res.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
    return { status: res.status, headers: res.headers, data };
  };
}

// ---------------------------------------------------------------------------
// 3. DETERMINISTIC, VERIFIED ROLLBACK (NO WILDCARDS, NON-ZERO EXIT ON FAILURE)
// ---------------------------------------------------------------------------
async function recoverPartialRecordsByExactRunIdentifiers() {
  const emails = [...manifest.testEmails];
  const hospRegs = [...manifest.hospitalRegNumbers];
  const docRegs = [...manifest.doctorRegNumbers];

  const assertRecoveryOk = (label, error) => {
    if (error) {
      throw new Error(`Recovery query failed (${label}): ${error.message}`);
    }
  };

  if (emails.length > 0) {
    const { data: profs, error: profErr } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .in('email', emails);
    assertRecoveryOk('profiles.byEmail', profErr);
    for (const p of profs || []) {
      trackId(manifest.profileIds, p.id);
      manifest.authUserIds.add(p.id);
    }

    // Recover any Auth users whose profile insert failed mid-registration (exact Set match, no wildcards)
    let page = 1;
    const maxPages = 50;
    while (true) {
      const { data: listed, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      assertRecoveryOk(`auth.admin.listUsers(page=${page})`, listErr);
      const users = listed?.users || [];
      for (const u of users) {
        if (u.email && manifest.testEmails.has(u.email.toLowerCase())) {
          manifest.authUserIds.add(u.id);
          trackId(manifest.profileIds, u.id);
        }
      }
      if (users.length < 200) break;
      if (page >= maxPages) {
        throw new Error(
          `Recovery Auth user scan reached safety ceiling (${maxPages * 200} users) without exhausting Auth list.`
        );
      }
      page += 1;
    }
  }

  if (hospRegs.length > 0) {
    const { data: hosps, error: hospErr } = await supabaseAdmin
      .from('hospitals')
      .select('id')
      .in('registration_number', hospRegs);
    assertRecoveryOk('hospitals.byReg', hospErr);
    for (const h of hosps || []) trackId(manifest.hospitalIds, h.id);
  }

  if (docRegs.length > 0) {
    const { data: docs, error: docErr } = await supabaseAdmin
      .from('doctors')
      .select('id')
      .in('medical_registration_number', docRegs);
    assertRecoveryOk('doctors.byMedReg', docErr);
    for (const d of docs || []) trackId(manifest.doctorIds, d.id);
  }

  const profileIds = [...manifest.profileIds];
  if (profileIds.length > 0) {
    const [patsRes, docsRes, hospsRes] = await Promise.all([
      supabaseAdmin.from('patients').select('id').in('profile_id', profileIds),
      supabaseAdmin.from('doctors').select('id').in('profile_id', profileIds),
      supabaseAdmin.from('hospitals').select('id').in('admin_user_id', profileIds),
    ]);
    assertRecoveryOk('patients.byProfile', patsRes.error);
    assertRecoveryOk('doctors.byProfile', docsRes.error);
    assertRecoveryOk('hospitals.byAdminUser', hospsRes.error);

    for (const p of patsRes.data || []) trackId(manifest.patientIds, p.id);
    for (const d of docsRes.data || []) trackId(manifest.doctorIds, d.id);
    for (const h of hospsRes.data || []) trackId(manifest.hospitalIds, h.id);
  }

  const patientIds = [...manifest.patientIds];
  const hospitalIds = [...manifest.hospitalIds];

  if (patientIds.length > 0) {
    const [plansRes, rxsRes, medDocsRes, tasksRes, aptsRes, cgsRes, phlRes, dpaRes] = await Promise.all([
      supabaseAdmin.from('recovery_plans').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('prescriptions').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('medical_documents').select('id, storage_path').in('patient_id', patientIds),
      supabaseAdmin.from('care_tasks').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('appointments').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('caregiver_groups').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('patient_hospital_links').select('id').in('patient_id', patientIds),
      supabaseAdmin.from('doctor_patient_assignments').select('id').in('patient_id', patientIds),
    ]);
    assertRecoveryOk('recovery_plans.byPatient', plansRes.error);
    assertRecoveryOk('prescriptions.byPatient', rxsRes.error);
    assertRecoveryOk('medical_documents.byPatient', medDocsRes.error);
    assertRecoveryOk('care_tasks.byPatient', tasksRes.error);
    assertRecoveryOk('appointments.byPatient', aptsRes.error);
    assertRecoveryOk('caregiver_groups.byPatient', cgsRes.error);
    assertRecoveryOk('patient_hospital_links.byPatient', phlRes.error);
    assertRecoveryOk('doctor_patient_assignments.byPatient', dpaRes.error);

    for (const r of plansRes.data || []) trackId(manifest.planIds, r.id);
    for (const r of rxsRes.data || []) trackId(manifest.prescriptionIds, r.id);
    for (const d of medDocsRes.data || []) {
      trackId(manifest.medicalDocIds, d.id);
      if (d.storage_path) manifest.medicalStoragePaths.add(d.storage_path);
    }
    for (const t of tasksRes.data || []) trackId(manifest.careTaskIds, t.id);
    for (const a of aptsRes.data || []) trackId(manifest.appointmentIds, a.id);
    for (const c of cgsRes.data || []) trackId(manifest.caregiverIds, c.id);
    for (const l of phlRes.data || []) trackId(manifest.patientHospitalLinkIds, l.id);
    for (const a of dpaRes.data || []) trackId(manifest.assignmentIds, a.id);
  }

  if (hospitalIds.length > 0) {
    const [hDocsRes, hOtpsRes, dInvsRes, pInvsRes, affsRes] = await Promise.all([
      supabaseAdmin.from('hospital_documents').select('id, storage_path').in('hospital_id', hospitalIds),
      supabaseAdmin.from('hospital_email_otps').select('id').in('hospital_id', hospitalIds),
      supabaseAdmin.from('doctor_invitations').select('id').in('hospital_id', hospitalIds),
      supabaseAdmin.from('patient_invitations').select('id').in('hospital_id', hospitalIds),
      supabaseAdmin.from('doctor_hospital_affiliations').select('id').in('hospital_id', hospitalIds),
    ]);
    assertRecoveryOk('hospital_documents.byHospital', hDocsRes.error);
    assertRecoveryOk('hospital_email_otps.byHospital', hOtpsRes.error);
    assertRecoveryOk('doctor_invitations.byHospital', dInvsRes.error);
    assertRecoveryOk('patient_invitations.byHospital', pInvsRes.error);
    assertRecoveryOk('doctor_hospital_affiliations.byHospital', affsRes.error);

    for (const d of hDocsRes.data || []) {
      trackId(manifest.hospitalDocIds, d.id);
      if (d.storage_path) manifest.hospitalStoragePaths.add(d.storage_path);
    }
    for (const o of hOtpsRes.data || []) trackId(manifest.hospitalEmailOtpIds, o.id);
    for (const i of dInvsRes.data || []) trackId(manifest.doctorInviteIds, i.id);
    for (const i of pInvsRes.data || []) trackId(manifest.patientInviteIds, i.id);
    for (const a of affsRes.data || []) trackId(manifest.affiliationIds, a.id);
  }
}

async function rollbackManifest() {
  const rollbackErrors = [];
  const report = {
    recovery: 'PASS',
    storage: 'PASS',
    notificationsAndAudit: 'PASS',
    clinicalRecords: 'PASS',
    linksAndInvitations: 'PASS',
    hospitalsAndDocs: 'PASS',
    rolesAndProfiles: 'PASS',
    authUsers: 'PASS',
    postVerification: 'PASS',
  };

  try {
    await recoverPartialRecordsByExactRunIdentifiers();
  } catch (err) {
    report.recovery = 'FAIL';
    report.postVerification = 'FAIL';
    rollbackErrors.push(`recoverPartialRecords: ${err.message}`);
  }

  const userIds = [...manifest.profileIds];
  const hospitalIds = [...manifest.hospitalIds];
  const doctorIds = [...manifest.doctorIds];
  const patientIds = [...manifest.patientIds];
  const relatedEntityIds = [...manifest.trackedEntityIds];
  const medPaths = [...manifest.medicalStoragePaths];
  const hospPaths = [...manifest.hospitalStoragePaths];

  const delIn = async (section, table, col, ids) => {
    if (!ids.length) return;
    const { error } = await supabaseAdmin.from(table).delete().in(col, ids);
    if (error) {
      report[section] = 'FAIL';
      rollbackErrors.push(`${table}.${col}: ${error.message}`);
    }
  };

  // 1. Storage objects cleanup (inspect every error)
  if (medPaths.length > 0) {
    const { error } = await supabaseAdmin.storage.from(env.medicalBucket).remove(medPaths);
    if (error) {
      report.storage = 'FAIL';
      rollbackErrors.push(`storage.remove(${env.medicalBucket}): ${error.message}`);
    }
  }
  if (hospPaths.length > 0) {
    const { error } = await supabaseAdmin.storage.from(env.hospitalBucket).remove(hospPaths);
    if (error) {
      report.storage = 'FAIL';
      rollbackErrors.push(`storage.remove(${env.hospitalBucket}): ${error.message}`);
    }
  }

  // 2. Notifications (by test userIds AND exact test related_entity_id, covering Superadmin alerts)
  await delIn('notificationsAndAudit', 'notifications', 'user_id', userIds);
  await delIn('notificationsAndAudit', 'notifications', 'related_entity_id', relatedEntityIds);
  await delIn('notificationsAndAudit', 'audit_logs', 'actor_user_id', userIds);
  await delIn('notificationsAndAudit', 'audit_logs', 'entity_id', relatedEntityIds);

  // 3. Clinical records in reverse FK order
  await delIn('clinicalRecords', 'patient_checkins', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'health_measurements', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'care_tasks', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'appointments', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'caregiver_groups', 'patient_id', patientIds);

  const rxIds = [...manifest.prescriptionIds];
  const planIds = [...manifest.planIds];
  await delIn('clinicalRecords', 'prescription_versions', 'prescription_id', rxIds);
  await delIn('clinicalRecords', 'prescriptions', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'recovery_plan_versions', 'recovery_plan_id', planIds);
  await delIn('clinicalRecords', 'recovery_plans', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'document_chunks', 'patient_id', patientIds);
  await delIn('clinicalRecords', 'medical_documents', 'patient_id', patientIds);

  // 4. Links, assignments & invitations
  await delIn('linksAndInvitations', 'doctor_patient_assignments', 'patient_id', patientIds);
  await delIn('linksAndInvitations', 'doctor_patient_assignments', 'doctor_id', doctorIds);
  await delIn('linksAndInvitations', 'patient_hospital_links', 'patient_id', patientIds);
  await delIn('linksAndInvitations', 'patient_invitations', 'hospital_id', hospitalIds);
  await delIn('linksAndInvitations', 'doctor_invitations', 'hospital_id', hospitalIds);
  await delIn('linksAndInvitations', 'doctor_hospital_affiliations', 'hospital_id', hospitalIds);
  await delIn('linksAndInvitations', 'doctor_hospital_affiliations', 'doctor_id', doctorIds);

  // 5. Hospital verification history, OTPs, documents & hospitals
  await delIn('hospitalsAndDocs', 'hospital_email_otps', 'hospital_id', hospitalIds);
  await delIn('hospitalsAndDocs', 'hospital_email_otps', 'admin_user_id', userIds);
  await delIn('hospitalsAndDocs', 'hospital_verification_history', 'hospital_id', hospitalIds);
  await delIn('hospitalsAndDocs', 'hospital_documents', 'hospital_id', hospitalIds);
  await delIn('hospitalsAndDocs', 'hospitals', 'id', hospitalIds);

  // 6. Role tables & profiles
  await delIn('rolesAndProfiles', 'patients', 'id', patientIds);
  await delIn('rolesAndProfiles', 'doctors', 'id', doctorIds);
  await delIn('rolesAndProfiles', 'profiles', 'id', userIds);

  // 7. Supabase Auth users
  for (const uid of manifest.authUserIds) {
    const { error } = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (error && !/not found/i.test(error.message || '')) {
      report.authUsers = 'FAIL';
      rollbackErrors.push(`auth.deleteUser(${uid}): ${error.message}`);
    }
  }

  // 8. Post-rollback verification across every affected table, Storage path, and Auth user
  if (report.recovery === 'FAIL') {
    console.log('\n[CLEANUP REPORT]', JSON.stringify(report, null, 2));
    console.error('[CLEANUP ERRORS]', rollbackErrors);
    throw new Error(
      `Partial-registration recovery failed (${rollbackErrors.length} error(s)); cannot verify complete cleanup.`
    );
  }

  const verifyZero = async (table, col, ids) => {
    if (!ids.length) return;
    const { count, error } = await supabaseAdmin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .in(col, ids);
    if (error || (count ?? 0) > 0) {
      report.postVerification = 'FAIL';
      rollbackErrors.push(
        `verifyZero(${table}.${col}): ${error ? error.message : `${count} leftover rows`}`
      );
    }
  };

  await Promise.all([
    verifyZero('profiles', 'id', userIds),
    verifyZero('hospitals', 'id', hospitalIds),
    verifyZero('hospital_email_otps', 'hospital_id', hospitalIds),
    verifyZero('hospital_email_otps', 'admin_user_id', userIds),
    verifyZero('hospital_documents', 'hospital_id', hospitalIds),
    verifyZero('hospital_verification_history', 'hospital_id', hospitalIds),
    verifyZero('doctors', 'id', doctorIds),
    verifyZero('doctor_hospital_affiliations', 'hospital_id', hospitalIds),
    verifyZero('doctor_hospital_affiliations', 'doctor_id', doctorIds),
    verifyZero('doctor_invitations', 'hospital_id', hospitalIds),
    verifyZero('doctor_invitations', 'invited_by', userIds),
    verifyZero('patients', 'id', patientIds),
    verifyZero('patient_invitations', 'hospital_id', hospitalIds),
    verifyZero('patient_invitations', 'created_by', userIds),
    verifyZero('patient_hospital_links', 'patient_id', patientIds),
    verifyZero('patient_hospital_links', 'hospital_id', hospitalIds),
    verifyZero('doctor_patient_assignments', 'patient_id', patientIds),
    verifyZero('doctor_patient_assignments', 'doctor_id', doctorIds),
    verifyZero('medical_documents', 'patient_id', patientIds),
    verifyZero('document_chunks', 'patient_id', patientIds),
    verifyZero('recovery_plans', 'patient_id', patientIds),
    verifyZero('recovery_plan_versions', 'recovery_plan_id', planIds),
    verifyZero('prescriptions', 'patient_id', patientIds),
    verifyZero('prescription_versions', 'prescription_id', rxIds),
    verifyZero('caregiver_groups', 'patient_id', patientIds),
    verifyZero('care_tasks', 'patient_id', patientIds),
    verifyZero('appointments', 'patient_id', patientIds),
    verifyZero('patient_checkins', 'patient_id', patientIds),
    verifyZero('health_measurements', 'patient_id', patientIds),
    verifyZero('notifications', 'user_id', userIds),
    verifyZero('notifications', 'related_entity_id', relatedEntityIds),
    verifyZero('audit_logs', 'actor_user_id', userIds),
    verifyZero('audit_logs', 'entity_id', relatedEntityIds),
  ]);

  // Verify Storage paths are absent (any .list() error MUST fail verification)
  const verifyStorageAbsent = async (bucket, storagePaths) => {
    for (const p of storagePaths) {
      const rawDir = path.posix.dirname(p);
      const dir = rawDir === '.' ? '' : rawDir;
      const base = path.posix.basename(p);
      const { data, error } = await supabaseAdmin.storage.from(bucket).list(dir, { search: base });
      if (error) {
        report.postVerification = 'FAIL';
        rollbackErrors.push(`verifyStorageAbsent(${bucket}/${p}): list error (${error.message})`);
        continue;
      }
      if ((data || []).some((obj) => obj.name === base)) {
        report.postVerification = 'FAIL';
        rollbackErrors.push(`verifyStorageAbsent(${bucket}/${p}): object still exists`);
      }
    }
  };

  await verifyStorageAbsent(env.medicalBucket, medPaths);
  await verifyStorageAbsent(env.hospitalBucket, hospPaths);

  // Verify Auth users are absent (only explicit 404 / "User not found" counts as confirmed missing)
  for (const uid of manifest.authUserIds) {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(uid);
    if (data?.user) {
      report.postVerification = 'FAIL';
      rollbackErrors.push(`verifyAuthUserAbsent(${uid}): user still exists`);
      continue;
    }
    const isConfirmedMissing =
      Boolean(error) &&
      (error.status === 404 || /user not found/i.test(error.message || ''));
    if (!isConfirmedMissing) {
      report.postVerification = 'FAIL';
      rollbackErrors.push(
        `verifyAuthUserAbsent(${uid}): unable to confirm deletion (${error ? error.message || error.status : 'empty response without 404'})`
      );
    }
  }

  console.log('\n[CLEANUP REPORT]', JSON.stringify(report, null, 2));
  if (rollbackErrors.length > 0) {
    console.error('[CLEANUP ERRORS]', rollbackErrors);
    throw new Error(`Rollback failed with ${rollbackErrors.length} error(s).`);
  }
}

// ---------------------------------------------------------------------------
// 4. CONTROLLED LIVE INTEGRATION TEST SUITE
// ---------------------------------------------------------------------------
let server1 = null;
let server2 = null;
let testFailed = false;

try {
  clearCapturedTestEmails();
  server1 = await startServer();
  const api1 = makeApi(server1.address().port);

  // --- Stage 1: Provision isolated test Superadmin ---
  console.log(`[LIVE TEST ${runTag}] Stage 1: Provision isolated test Superadmin...`);
  const saEmail = `${runTag}.superadmin@everwell.test`;
  manifest.testEmails.add(saEmail);

  const { data: saAuth, error: saAuthErr } = await supabaseAdmin.auth.admin.createUser({
    email: saEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: 'Live Test Superadmin' },
  });
  if (saAuth?.user?.id) {
    manifest.authUserIds.add(saAuth.user.id);
    trackId(manifest.profileIds, saAuth.user.id);
  }
  assert.ok(!saAuthErr && saAuth?.user, saAuthErr?.message || 'Superadmin Auth creation failed');

  const { error: saProfErr } = await supabaseAdmin.from('profiles').insert({
    id: saAuth.user.id,
    email: saEmail,
    full_name: 'Live Test Superadmin',
    role: 'SUPERADMIN',
    preferred_language: 'en',
    avatar_initials: 'LS',
    is_active: true,
  });
  assert.ok(!saProfErr, saProfErr?.message);

  const saLogin = await api1('/auth/login', { method: 'POST', body: { email: saEmail, password } });
  assert.equal(saLogin.status, 200);
  assert.ok(saLogin.data.token);
  const saToken = saLogin.data.token;

  // --- Stage 2: Public registration guardrails & live Supabase Auth signups ---
  console.log(`[LIVE TEST ${runTag}] Stage 2: Auth signup & SUPERADMIN public registration block...`);
  const blockedSaEmail = `${runTag}.blocked@everwell.test`;
  manifest.testEmails.add(blockedSaEmail);
  const blockedSa = await api1('/auth/register', {
    method: 'POST',
    body: { email: blockedSaEmail, password, full_name: 'Blocked SA', role: 'SUPERADMIN' },
  });
  assert.equal(blockedSa.status, 403);

  async function registerTracked(payload) {
    manifest.testEmails.add(payload.email.toLowerCase());
    if (payload.hospital_registration_number) {
      manifest.hospitalRegNumbers.add(payload.hospital_registration_number);
    }
    if (payload.medical_registration_number) {
      manifest.doctorRegNumbers.add(payload.medical_registration_number);
    }
    const res = await api1('/auth/register', { method: 'POST', body: payload });
    // Track any created IDs BEFORE asserting status
    if (res.data?.user?.id) {
      manifest.authUserIds.add(res.data.user.id);
      trackId(manifest.profileIds, res.data.user.id);
    }
    if (res.data?.context?.hospital?.id) trackId(manifest.hospitalIds, res.data.context.hospital.id);
    if (res.data?.context?.doctor?.id) trackId(manifest.doctorIds, res.data.context.doctor.id);
    if (res.data?.context?.patient?.id) trackId(manifest.patientIds, res.data.context.patient.id);
    assert.equal(res.status, 201, `Register failed for ${payload.email}: ${JSON.stringify(res.data)}`);
    assert.ok(res.data.token, 'Live registration must return a non-null Supabase JWT');
    return res.data;
  }

  const hospReg = await registerTracked({
    email: `${runTag}.hospital@everwell.test`,
    password,
    full_name: 'Live Test Hospital Admin',
    phone: '+91-9000000001',
    role: 'HOSPITAL_ADMIN',
    hospital_name: `Everwell Live Test Hospital ${runTag}`,
    hospital_registration_number: `REG-${runTag}`,
    hfr_id: `HFR-${runTag}`,
    address_line: '10 Test Corridor',
    city: 'Pune',
    state: 'Maharashtra',
  });

  const drAReg = await registerTracked({
    email: `${runTag}.dra@everwell.test`,
    password,
    full_name: 'Dr. Live Assigned',
    role: 'DOCTOR',
    medical_registration_number: `MED-A-${runTag}`,
    specialization: 'Cardiology',
  });

  const drBReg = await registerTracked({
    email: `${runTag}.drb@everwell.test`,
    password,
    full_name: 'Dr. Live Unassigned',
    role: 'DOCTOR',
    medical_registration_number: `MED-B-${runTag}`,
    specialization: 'Orthopedics',
  });

  const patAReg = await registerTracked({
    email: `${runTag}.pata@everwell.test`,
    password,
    full_name: 'Live Patient A',
    role: 'PATIENT',
  });

  const patBReg = await registerTracked({
    email: `${runTag}.patb@everwell.test`,
    password,
    full_name: 'Live Patient B',
    role: 'PATIENT',
  });

  // Local signed route MUST be disabled in live mode
  assert.equal((await api1('/documents/signed/fake-token')).status, 404);

  // --- Stage 3: Unverified hospital gates, private Storage upload, Superadmin OCR & verification ---
  console.log(`[LIVE TEST ${runTag}] Stage 3: Express unverified hospital denials + Storage + Superadmin...`);
  const hospId = hospReg.context.hospital.id;

  // Express RBAC: Hospital cannot self-verify or invite doctors/patients while PENDING
  assert.equal(
    (await api1('/hospital/profile', { method: 'PATCH', token: hospReg.token, body: { verification_status: 'VERIFIED' } }))
      .status,
    403
  );
  assert.equal(
    (
      await api1('/hospital/doctor-invitations', {
        method: 'POST',
        token: hospReg.token,
        body: { doctor_email: `${runTag}.dra@everwell.test`, doctor_name: 'Dr. Live Assigned', department: 'Cardiology' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await api1('/hospital/patient-invitations', {
        method: 'POST',
        token: hospReg.token,
        body: {
          patient_name: 'Live Patient A',
          doctor_id: drAReg.context.doctor.id,
          admission_reference: `ADM-${runTag}`,
        },
      })
    ).status,
    403
  );

  // Verify real Hospital Email OTP dispatched into safe test outbox (never returned in API response)
  assert.equal(hospReg.otpDispatch?.sent, true);
  assert.equal(hospReg.context.hospital.email_verified, false);
  assert.equal(hospReg.context.hospital.verification_status, 'PENDING');
  const sentOtpEmail = getLastCapturedTestEmail(hospReg.user.email);
  assert.ok(sentOtpEmail, 'Hospital OTP email must be captured in safe EMAIL_PROVIDER=test outbox');
  const otpMatch = String(sentOtpEmail.text || '').match(/\b(\d{6})\b/);
  assert.ok(otpMatch, 'Captured email must contain a 6-digit verification code');
  const realHospitalOtp = otpMatch[1];
  assert.equal(JSON.stringify(hospReg).includes(realHospitalOtp), false, 'Registration API must never leak OTP');

  // Track generated OTP row ID for explicit manifest tracking as well
  const { data: otpRows, error: otpQueryErr } = await supabaseAdmin
    .from('hospital_email_otps')
    .select('id, otp_hash')
    .eq('hospital_id', hospId);
  assert.equal(otpQueryErr, null, `hospital_email_otps query failed: ${otpQueryErr?.message}`);
  assert.ok((otpRows || []).length >= 1, 'Expected persisted hospital_email_otps row in Supabase');
  for (const r of otpRows || []) {
    trackId(manifest.hospitalEmailOtpIds, r.id);
    assert.notEqual(r.otp_hash, realHospitalOtp, 'Stored OTP must be hashed');
  }

  // Wrong OTP must fail; real OTP succeeds once, leaves status PENDING, and blocks replay
  const wrongOtp = realHospitalOtp === '000000' ? '999999' : '000000';
  assert.equal(
    (await api1('/hospital/email-otp/verify', { method: 'POST', token: hospReg.token, body: { otp: wrongOtp } })).status,
    400
  );
  const otpVerifyRes = await api1('/hospital/email-otp/verify', {
    method: 'POST',
    token: hospReg.token,
    body: { otp: realHospitalOtp },
  });
  assert.equal(otpVerifyRes.status, 200);
  assert.equal(otpVerifyRes.data.hospital.email_verified, true);
  assert.equal(otpVerifyRes.data.hospital.verification_status, 'PENDING');
  assert.equal(JSON.stringify(otpVerifyRes.data).includes(realHospitalOtp), false);
  assert.equal(
    (await api1('/hospital/email-otp/verify', { method: 'POST', token: hospReg.token, body: { otp: realHospitalOtp } })).status,
    400
  );

  const { data: hospAuditRows } = await supabaseAdmin
    .from('audit_logs')
    .select('action, new_value, reason')
    .eq('entity_id', hospId);
  assert.equal(JSON.stringify(hospAuditRows || []).includes(realHospitalOtp), false, 'Audit logs must never leak OTP');

  const hospDocFd = new FormData();
  hospDocFd.append('document_type', 'REGISTRATION_CERTIFICATE');
  hospDocFd.append(
    'file',
    new Blob([`FICTIONAL LIVE TEST CERT: REG-${runTag}`], { type: 'text/plain' }),
    `cert-${runTag}.txt`
  );
  const hospDocUp = await api1('/hospital/documents', {
    method: 'POST',
    token: hospReg.token,
    body: hospDocFd,
  });
  if (hospDocUp.data?.document?.id) trackId(manifest.hospitalDocIds, hospDocUp.data.document.id);
  if (hospDocUp.data?.document?.storage_path) manifest.hospitalStoragePaths.add(hospDocUp.data.document.storage_path);
  assert.equal(hospDocUp.status, 201);

  const ocrRes = await api1(`/superadmin/hospitals/${hospId}/ocr/${hospDocUp.data.document.id}`, {
    method: 'POST',
    token: saToken,
  });
  assert.equal(ocrRes.status, 200);
  assert.match(ocrRes.data.document.ocr_text, new RegExp(`REG-${runTag}`));

  const saSigned = await api1(`/documents/${hospDocUp.data.document.id}/signed-url?type=hospital`, {
    token: saToken,
  });
  assert.equal(saSigned.status, 200);
  assert.match(saSigned.data.signedUrl, /^https:\/\/.+\.supabase\.co\/storage\/v1\/object\/sign\//);

  // Actual HTTP download via generated signed URL
  const hospSignedDl = await fetch(saSigned.data.signedUrl);
  assert.equal(hospSignedDl.status, 200);
  assert.match(await hospSignedDl.text(), new RegExp(`REG-${runTag}`));

  const saApprove = await api1(`/superadmin/hospitals/${hospId}/decision`, {
    method: 'POST',
    token: saToken,
    body: { decision: 'VERIFIED', notes: `Live test verification approval ${runTag}` },
  });
  assert.equal(saApprove.status, 200);

  // --- Stage 4: Doctor invitation & affiliation + Patient linking ---
  console.log(`[LIVE TEST ${runTag}] Stage 4: Doctor affiliation & patient linking...`);
  const docInvite = await api1('/hospital/doctor-invitations', {
    method: 'POST',
    token: hospReg.token,
    body: { doctor_email: `${runTag}.dra@everwell.test`, doctor_name: 'Dr. Live Assigned', department: 'Cardiology' },
  });
  if (docInvite.data?.invitation?.id) trackId(manifest.doctorInviteIds, docInvite.data.invitation.id);
  assert.equal(docInvite.status, 201);

  const acceptDoc = await api1('/doctor/invitations/accept', {
    method: 'POST',
    token: drAReg.token,
    body: { token: docInvite.data.invitation.token },
  });
  if (acceptDoc.data?.affiliation?.id) trackId(manifest.affiliationIds, acceptDoc.data.affiliation.id);
  assert.equal(acceptDoc.status, 200);

  const confirmAff = await api1(`/hospital/affiliations/${acceptDoc.data.affiliation.id}`, {
    method: 'PATCH',
    token: hospReg.token,
    body: { status: 'ACTIVE', reason: 'Live test affiliation confirmation' },
  });
  assert.equal(confirmAff.status, 200);

  const patInvite = await api1('/hospital/patient-invitations', {
    method: 'POST',
    token: hospReg.token,
    body: {
      patient_name: 'Live Patient A',
      patient_email: `${runTag}.pata@everwell.test`,
      doctor_id: drAReg.context.doctor.id,
      admission_reference: `ADM-${runTag}`,
    },
  });
  if (patInvite.data?.invitation?.id) trackId(manifest.patientInviteIds, patInvite.data.invitation.id);
  assert.equal(patInvite.status, 201);

  const linkPat = await api1('/patient/invitations/accept', {
    method: 'POST',
    token: patAReg.token,
    body: { invitation_code: patInvite.data.invitation.invitation_code },
  });
  assert.equal(linkPat.status, 200);

  // Unassigned doctor B blocked by Express before upload buffering
  assert.equal(
    (await api1(`/doctor/patients/${patAReg.context.patient.id}`, { token: drBReg.token })).status,
    403
  );

  // --- Stage 5: Discharge upload -> Draft isolation -> Direct PostgreSQL RLS verification -> Doctor approval ---
  console.log(`[LIVE TEST ${runTag}] Stage 5: Discharge upload, Draft isolation & direct PostgreSQL RLS checks...`);
  const disPayload =
    'DIAGNOSIS:\nPost-Angioplasty stable recovery.\n\nDISCHARGE MEDICATIONS:\n1. Tab. Ecosprin 75 mg - Once daily after breakfast for 30 days.\n\nDIETARY INSTRUCTIONS:\n- Low-sodium home-cooked meals.\n\nWARNING SIGNS:\n- Chest tightness or fever above 100.4F.';
  const disFd = new FormData();
  disFd.append('title', `Live Discharge ${runTag}`);
  disFd.append('file', new Blob([disPayload], { type: 'text/plain' }), `discharge-${runTag}.txt`);

  const disUp = await api1(`/doctor/patients/${patAReg.context.patient.id}/discharge-documents`, {
    method: 'POST',
    token: drAReg.token,
    body: disFd,
  });
  if (disUp.data?.document?.id) trackId(manifest.medicalDocIds, disUp.data.document.id);
  if (disUp.data?.document?.storage_path) manifest.medicalStoragePaths.add(disUp.data.document.storage_path);
  if (disUp.data?.draftPlan?.id) trackId(manifest.planIds, disUp.data.draftPlan.id);
  for (const rx of disUp.data?.draftPlan?.prescriptions || []) trackId(manifest.prescriptionIds, rx.id);
  assert.equal(disUp.status, 201);

  const medDocId = disUp.data.document.id;
  const medStoragePath = disUp.data.document.storage_path;
  const planId = disUp.data.draftPlan.id;

  const extractionProvider = disUp.data.extractionMeta?.aiProvider;
  console.log(
    `[AI EXTRACTION PROVIDER] ${extractionProvider} (${
      extractionProvider === 'demo_heuristic'
        ? 'FALLBACK MODE — local clinical-section heuristics; Ollama/external LLM not asserted'
        : 'LIVE LLM PROVIDER'
    })`
  );

  // Express authorization check: Draft invisible to Patient A
  assert.equal((await api1('/patient/dashboard', { token: patAReg.token })).data.activePlans.length, 0);
  assert.equal((await api1(`/documents/${medDocId}/signed-url?type=medical`, { token: patAReg.token })).status, 403);

  // Direct PostgreSQL RLS check (bypassing Express, using user-scoped JWTs + anon key)
  const rlsPatA = createUserScopedRestClient(patAReg.token);
  const rlsPatB = createUserScopedRestClient(patBReg.token);
  const rlsDrA = createUserScopedRestClient(drAReg.token);
  const rlsDrB = createUserScopedRestClient(drBReg.token);
  const rlsAnon = createUserScopedRestClient(null);

  const [rlsDraftPatA, rlsDraftDrA, rlsDraftDrB] = await Promise.all([
    rlsPatA.from('medical_documents').select('id').eq('id', medDocId),
    rlsDrA.from('medical_documents').select('id').eq('id', medDocId),
    rlsDrB.from('medical_documents').select('id').eq('id', medDocId),
  ]);
  assert.equal(rlsDraftPatA.data?.length || 0, 0, 'PostgreSQL RLS must hide unapproved medical_documents from Patient A');
  assert.equal(rlsDraftDrA.data?.length || 0, 1, 'PostgreSQL RLS must allow assigned Doctor A to see medical_documents');
  assert.equal(rlsDraftDrB.data?.length || 0, 0, 'PostgreSQL RLS must hide medical_documents from unassigned Doctor B');

  const { data: rlsDraftPlanPatA } = await rlsPatA.from('recovery_plans').select('id').eq('id', planId);
  assert.equal(rlsDraftPlanPatA?.length || 0, 0, 'PostgreSQL RLS must hide DRAFT recovery_plans from Patient A');

  // Doctor edits & explicitly approves plan
  assert.equal(
    (
      await api1(`/doctor/recovery-plans/${planId}`, {
        method: 'PUT',
        token: drAReg.token,
        body: { title: `Approved Live Plan ${runTag}`, change_reason: 'Pre-approval edit' },
      })
    ).status,
    200
  );
  const approvePlan = await api1(`/doctor/recovery-plans/${planId}/approve`, {
    method: 'POST',
    token: drAReg.token,
    body: { approval_notes: 'Live test explicit physician approval' },
  });
  assert.equal(approvePlan.status, 200);
  assert.equal(approvePlan.data.plan.status, 'ACTIVE');

  // --- Stage 6: Post-approval PostgreSQL RLS, Storage authorization, Express RBAC & RAG ---
  console.log(`[LIVE TEST ${runTag}] Stage 6: Post-approval RLS, Storage denial/download, Express RBAC & RAG...`);
  const [rlsApprovedPatA, rlsApprovedPatB, rlsApprovedAnon, rlsChunksPatA, rlsChunksPatB] = await Promise.all([
    rlsPatA.from('medical_documents').select('id').eq('id', medDocId),
    rlsPatB.from('medical_documents').select('id').eq('id', medDocId),
    rlsAnon.from('medical_documents').select('id').eq('id', medDocId),
    rlsPatA.from('document_chunks').select('id, document_title').eq('document_id', medDocId),
    rlsPatB.from('document_chunks').select('id').eq('document_id', medDocId),
  ]);
  assert.equal(rlsApprovedPatA.data?.length || 0, 1, 'PostgreSQL RLS must expose APPROVED doc to owning Patient A');
  assert.equal(rlsApprovedPatB.data?.length || 0, 0, 'PostgreSQL RLS must block Patient B from Patient A doc');
  assert.equal(rlsApprovedAnon.data?.length || 0, 0, 'PostgreSQL RLS must block anon from medical_documents');
  assert.ok((rlsChunksPatA.data?.length || 0) >= 1, 'PostgreSQL RLS must allow Patient A approved chunks');
  assert.equal(rlsChunksPatB.data?.length || 0, 0, 'PostgreSQL RLS must block Patient B from Patient A chunks');

  // Patient cannot directly mutate prescriptions dosage via PostgreSQL RLS
  const firstRxId = [...manifest.prescriptionIds][0];
  if (firstRxId) {
    const { data: rlsRxPatch } = await rlsPatA
      .from('prescriptions')
      .update({ dosage: '9999 mg' })
      .eq('id', firstRxId)
      .select('id');
    assert.equal(rlsRxPatch?.length || 0, 0, 'PostgreSQL RLS must block patient prescription dosage updates');
  }

  // Storage authorization tests:
  // 1) Public URL fetch must fail (buckets are private)
  const publicBucketFetch = await fetch(
    `${env.supabaseUrl}/storage/v1/object/public/${env.medicalBucket}/${medStoragePath}`
  );
  assert.notEqual(publicBucketFetch.status, 200, 'Private medical bucket must reject public object URL');

  // 2) Anon direct Storage download & upload must be denied
  const { error: anonDlErr } = await rlsAnon.storage.from(env.medicalBucket).download(medStoragePath);
  assert.ok(anonDlErr, 'Anonymous Storage download from private bucket must be denied');
  const { error: anonUpErr } = await rlsAnon.storage
    .from(env.medicalBucket)
    .upload(`unauth/${runTag}.txt`, new Blob(['denied'], { type: 'text/plain' }));
  assert.ok(anonUpErr, 'Anonymous Storage upload to private bucket must be denied');

  // 3) Patient A signed URL downloads actual bytes via HTTP
  const patSigned = await api1(`/documents/${medDocId}/signed-url?type=medical`, { token: patAReg.token });
  assert.equal(patSigned.status, 200);
  assert.match(patSigned.data.signedUrl, /^https:\/\/.+\.supabase\.co\/storage\/v1\/object\/sign\//);
  const patSignedDl = await fetch(patSigned.data.signedUrl);
  assert.equal(patSignedDl.status, 200);
  assert.match(await patSignedDl.text(), /Post-Angioplasty stable recovery/);

  // Express RBAC tests:
  // - Cross-patient medical document denial
  assert.equal((await api1(`/documents/${medDocId}/signed-url?type=medical`, { token: patBReg.token })).status, 403);
  // - Superadmin medical document denial
  assert.equal((await api1(`/documents/${medDocId}/signed-url?type=medical`, { token: saToken })).status, 403);

  // Patient dashboard, task completion, dosage edit denial, check-in, measurement, caregiver
  const patDash = await api1('/patient/dashboard', { token: patAReg.token });
  assert.equal(patDash.data.activePlans.length, 1);
  assert.ok(patDash.data.todaysTasks.length >= 1);
  for (const t of patDash.data.todaysTasks) trackId(manifest.careTaskIds, t.id);

  const taskId = patDash.data.todaysTasks[0].id;
  // Express RBAC: Patient dosage modification blocked
  assert.equal(
    (await api1(`/patient/tasks/${taskId}`, { method: 'PATCH', token: patAReg.token, body: { status: 'COMPLETED', dosage: '500 mg' } }))
      .status,
    403
  );
  // Cross-patient task & caregiver isolation
  assert.equal(
    (await api1(`/patient/tasks/${taskId}`, { method: 'PATCH', token: patBReg.token, body: { status: 'COMPLETED' } })).status,
    404
  );
  // Valid task completion
  assert.equal(
    (await api1(`/patient/tasks/${taskId}`, { method: 'PATCH', token: patAReg.token, body: { status: 'COMPLETED' } })).status,
    200
  );

  const chkRes = await api1('/patient/checkins', {
    method: 'POST',
    token: patAReg.token,
    body: { mood_rating: 5, pain_level: 1, energy_level: 4, symptom_notes: `LiveCheckin-${runTag}` },
  });
  if (chkRes.data?.checkin?.id) trackId(manifest.checkinIds, chkRes.data.checkin.id);
  assert.equal(chkRes.status, 201);

  const measRes = await api1('/patient/measurements', {
    method: 'POST',
    token: patAReg.token,
    body: { metric_type: 'SPO2', value_primary: 98, unit: '%', notes: `LiveSpO2-${runTag}` },
  });
  if (measRes.data?.measurement?.id) trackId(manifest.measurementIds, measRes.data.measurement.id);
  assert.equal(measRes.status, 201);

  const cgRes = await api1('/patient/caregivers', {
    method: 'POST',
    token: patAReg.token,
    body: { caregiver_name: 'Live Caregiver', caregiver_email: `${runTag}.cg@everwell.test`, relationship: 'Spouse' },
  });
  if (cgRes.data?.caregiver?.id) trackId(manifest.caregiverIds, cgRes.data.caregiver.id);
  assert.equal(cgRes.status, 201);

  // RAG test with explicit fallback mode labelling
  const ragRes = await api1('/patient/ai-assistant', {
    method: 'POST',
    token: patAReg.token,
    body: { question: 'What dietary instructions should I follow?', language: 'en' },
  });
  assert.equal(ragRes.status, 200);
  assert.ok(ragRes.data.sources.length >= 1);
  const ragProvider = ragRes.data.aiProvider;
  console.log(
    `[AI RAG PROVIDER] ${ragProvider} (${
      ragProvider === 'grounded_extractive_demo'
        ? 'FALLBACK MODE — extractive document retrieval only; Ollama/external LLM not asserted'
        : 'LIVE LLM PROVIDER'
    })`
  );

  // Express RBAC: Revoked doctor affiliation & suspended hospital restrictions
  const affId = acceptDoc.data.affiliation.id;
  assert.equal(
    (await api1(`/hospital/affiliations/${affId}`, { method: 'PATCH', token: hospReg.token, body: { status: 'REMOVED' } }))
      .status,
    200
  );
  assert.equal((await api1(`/doctor/patients/${patAReg.context.patient.id}`, { token: drAReg.token })).status, 403);
  assert.equal((await api1(`/documents/${medDocId}/signed-url?type=medical`, { token: drAReg.token })).status, 403);

  // Re-activate affiliation, then suspend hospital and verify Doctor A & hospital privileged invites are blocked
  assert.equal(
    (await api1(`/hospital/affiliations/${affId}`, { method: 'PATCH', token: hospReg.token, body: { status: 'ACTIVE' } }))
      .status,
    200
  );
  assert.equal(
    (
      await api1(`/superadmin/hospitals/${hospId}/decision`, {
        method: 'POST',
        token: saToken,
        body: { decision: 'SUSPENDED', notes: `Live test suspension check ${runTag}` },
      })
    ).status,
    200
  );
  assert.equal((await api1(`/doctor/patients/${patAReg.context.patient.id}`, { token: drAReg.token })).status, 403);
  assert.equal(
    (
      await api1('/hospital/doctor-invitations', {
        method: 'POST',
        token: hospReg.token,
        body: { doctor_email: `${runTag}.drb@everwell.test`, doctor_name: 'Dr B', department: 'Ortho' },
      })
    ).status,
    403
  );

  // --- Stage 7: Fresh Express instance persistence check ---
  console.log(`[LIVE TEST ${runTag}] Stage 7: Fresh server instance persistence check...`);
  await new Promise((resolve) => server1.close(resolve));
  server1 = null;
  server2 = await startServer();
  const api2 = makeApi(server2.address().port);

  const patDash2 = await api2('/patient/dashboard', { token: patAReg.token });
  assert.ok(patDash2.data.checkins.some((c) => c.symptom_notes === `LiveCheckin-${runTag}`));
  assert.ok(patDash2.data.measurements.some((m) => m.notes === `LiveSpO2-${runTag}`));

  console.log(`\n[LIVE TEST ${runTag}] ALL LIVE SUPABASE INTEGRATION ASSERTIONS PASSED!`);
} catch (err) {
  testFailed = true;
  console.error(`[LIVE TEST ${runTag}] FAILED:`, err);
} finally {
  if (server1) await new Promise((resolve) => server1.close(resolve));
  if (server2) await new Promise((resolve) => server2.close(resolve));

  console.log(`[LIVE TEST ${runTag}] Running deterministic rollback of manifest test records...`);
  try {
    await rollbackManifest();
    console.log(`[LIVE TEST ${runTag}] Rollback verified complete.`);
  } catch (cleanupErr) {
    testFailed = true;
    console.error(`[LIVE TEST ${runTag}] ROLLBACK FAILED:`, cleanupErr);
  }

  if (testFailed) {
    process.exitCode = 1;
  }
}
