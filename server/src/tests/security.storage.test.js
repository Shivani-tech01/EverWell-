import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';

const testStorePath = path.join(os.tmpdir(), `everwell-security-${process.pid}-${Date.now()}.json`);
process.env.EVERWELL_SKIP_LISTEN = 'true';
process.env.DEMO_MODE = 'true';
process.env.EVERWELL_DEMO_STORE_PATH = testStorePath;

const { env } = await import('../config/env.js');
const { createEphemeralAnonClient } = await import('../config/supabase.js');
const { default: app } = await import('../server.js');
const { getStore, persistStore, resetDemoStore } = await import('../services/store.js');
const { escapeIlikePattern } = await import('../repositories/db.js');
const { resolveSafeLocalUploadPath } = await import('../services/storageService.js');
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
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, headers: res.headers, data };
}

async function login(email, password = 'EverwellDemo@2026') {
  const res = await api('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.data;
}

try {
  resetDemoStore();
  const designatedSa = await seedDesignatedSuperadminForTest({ env, getStore, persistStore });

  const drAnanya = await login('dr.ananya@everwell.demo');
  const drSiddharth = await login('dr.siddharth@everwell.demo');
  const arjun = await login('arjun.verma@everwell.demo');
  const sunita = await login('sunita.sharma@everwell.demo');
  const sahayadriAdmin = await login('admin@sahayadri.demo');
  const superadmin = await login(designatedSa.email, designatedSa.password);

  const arjunPatientId = arjun.context.patient.id;
  const sahayadriId = sahayadriAdmin.context.hospital.id;

  console.log('S1. Path traversal, ILIKE escaping & ephemeral anon client unit assertions...');
  assert.equal(escapeIlikePattern('100%_test\\x'), '100\\%\\_test\\\\x');
  if (env.supabaseUrl && env.supabaseAnonKey) {
    const c1 = createEphemeralAnonClient();
    const c2 = createEphemeralAnonClient();
    assert.ok(c1 && c2 && c1 !== c2, 'createEphemeralAnonClient must return distinct client instances');
  }
  for (const badPath of [
    '../.env',
    'medical-documents/../../.env',
    'C:\\Windows\\win.ini',
    '/etc/passwd',
    'medical-documents/good\0bad.pdf',
    '..\\uploads2\\leak.pdf',
  ]) {
    assert.throws(() => resolveSafeLocalUploadPath(badPath), /rejected|blocked|Invalid/i);
  }

  console.log('S2. Pre-upload doctor authorization runs BEFORE Multer file buffering...');
  {
    const fd = new FormData();
    // Disallowed .exe file — if Multer ran first this would return 400; pre-upload auth MUST return 403!
    fd.append('file', new Blob(['MZfakeexe'], { type: 'application/octet-stream' }), 'malware.exe');
    const res = await api(`/doctor/patients/${arjunPatientId}/discharge-documents`, {
      method: 'POST',
      token: drSiddharth.token,
      body: fd,
    });
    assert.equal(res.status, 403);
  }

  console.log('S3. Strict MIME + extension AND check + magic-byte validation...');
  {
    // Spoofed extension (.html with text/plain MIME)
    const fdHtml = new FormData();
    fdHtml.append('file', new Blob(['hello'], { type: 'text/plain' }), 'evil.html');
    const r1 = await api(`/doctor/patients/${arjunPatientId}/discharge-documents`, {
      method: 'POST',
      token: drAnanya.token,
      body: fdHtml,
    });
    assert.equal(r1.status, 400);

    // Fake PDF (wrong magic bytes)
    const fdFakePdf = new FormData();
    fdFakePdf.append('file', new Blob(['NOT_A_REAL_PDF'], { type: 'application/pdf' }), 'fake.pdf');
    const r2 = await api(`/doctor/patients/${arjunPatientId}/discharge-documents`, {
      method: 'POST',
      token: drAnanya.token,
      body: fdFakePdf,
    });
    assert.equal(r2.status, 400);

    // Active script payload inside .txt
    const fdScript = new FormData();
    fdScript.append('file', new Blob(['<script>alert(1)</script>'], { type: 'text/plain' }), 'note.txt');
    const r3 = await api(`/doctor/patients/${arjunPatientId}/discharge-documents`, {
      method: 'POST',
      token: drAnanya.token,
      body: fdScript,
    });
    assert.equal(r3.status, 400);

    // Valid plain text file upload MUST succeed
    const fdValid = new FormData();
    fdValid.append('title', 'Verified Discharge Text Upload');
    fdValid.append(
      'file',
      new Blob(['DIAGNOSIS:\nStable post-op recovery.\n\nDIETARY INSTRUCTIONS:\nLow salt diet.'], {
        type: 'text/plain',
      }),
      'discharge.txt'
    );
    const r4 = await api(`/doctor/patients/${arjunPatientId}/discharge-documents`, {
      method: 'POST',
      token: drAnanya.token,
      body: fdValid,
    });
    assert.equal(r4.status, 201);
    const uploadedDocId = r4.data.document.id;

    console.log('S4. Signed URL download safe headers + audit log + live-mode local route disabled...');
    const signedRes = await api(`/documents/${uploadedDocId}/signed-url?type=medical`, {
      token: drAnanya.token,
    });
    assert.equal(signedRes.status, 200);
    assert.ok(signedRes.data.signedUrl);
    assert.equal(signedRes.data.expiresInSeconds, 300);

    // Audit log recorded for DOCUMENT_SIGNED_URL_ISSUED
    const auditHit = getStore().audit_logs.find(
      (a) => a.action === 'DOCUMENT_SIGNED_URL_ISSUED' && a.entity_id === uploadedDocId
    );
    assert.ok(auditHit, 'Signed URL issuance must be audit logged');
    assert.equal(auditHit.actor_role, 'DOCTOR');

    // Fetch local signed URL and assert strict security headers
    const signedPath = signedRes.data.signedUrl.replace(/^\/api/, '');
    const dlRes = await api(signedPath);
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(dlRes.headers.get('content-disposition') || '', /^attachment; filename="/);
    assert.match(dlRes.headers.get('cache-control') || '', /no-store/);
    assert.match(dlRes.headers.get('content-security-policy') || '', /sandbox/);

    // Disable local signed route when DEMO_MODE=false
    env.demoMode = false;
    try {
      const disabledRes = await api(signedPath);
      assert.equal(disabledRes.status, 404);
    } finally {
      env.demoMode = true;
    }

    console.log('S5. Patient APPROVED status check + cross-patient & nonexistent uniform 403...');
    // Uploaded doc is status='EXTRACTED' and is_patient_visible=false -> patient gets 403
    const pDraft = await api(`/documents/${uploadedDocId}/signed-url?type=medical`, { token: arjun.token });
    assert.equal(pDraft.status, 403);

    // Even if is_patient_visible were flipped true while status !== 'APPROVED', patient MUST still get 403!
    const docRecord = getStore().medical_documents.find((d) => d.id === uploadedDocId);
    docRecord.is_patient_visible = true;
    const pUnapproved = await api(`/documents/${uploadedDocId}/signed-url?type=medical`, { token: arjun.token });
    assert.equal(pUnapproved.status, 403);

    // Cross-patient access blocked (Sunita cannot access Arjun's approved doc)
    const arjunApprovedDocId = '80000000-0000-4000-8000-000000000001';
    const crossPat = await api(`/documents/${arjunApprovedDocId}/signed-url?type=medical`, {
      token: sunita.token,
    });
    assert.equal(crossPat.status, 403);

    // Nonexistent doc ID also returns 403 (no existence oracle)
    const fakeId = await api(`/documents/${uuidv4()}/signed-url?type=medical`, { token: arjun.token });
    assert.equal(fakeId.status, 403);
  }

  console.log('S6. Doctor cross-hospital document scoping + active affiliation & verified hospital enforcement...');
  {
    const store = getStore();
    const otherHospitalDocId = uuidv4();
    store.medical_documents.push({
      id: otherHospitalDocId,
      patient_id: arjunPatientId,
      hospital_id: '50000000-0000-4000-8000-000000000002', // Narmada Care (Dr. Ananya NOT assigned here)
      uploaded_by_doctor_id: drSiddharth.context.doctor.id,
      title: 'Other Hospital Discharge Note',
      document_type: 'DISCHARGE_SUMMARY',
      file_name: 'other.txt',
      mime_type: 'text/plain',
      storage_path: null,
      extracted_text: 'Private to other hospital',
      status: 'APPROVED',
      is_patient_visible: true,
      created_at: new Date().toISOString(),
    });

    const patDetail = await api(`/doctor/patients/${arjunPatientId}`, { token: drAnanya.token });
    assert.equal(patDetail.status, 200);
    assert.equal(
      patDetail.data.documents.some((d) => d.id === otherHospitalDocId),
      false,
      'Doctor must not see patient documents from hospitals where they have no active assignment'
    );

    const crossHospDocUrl = await api(`/documents/${otherHospitalDocId}/signed-url?type=medical`, {
      token: drAnanya.token,
    });
    assert.equal(crossHospDocUrl.status, 403);

    // Revoke Dr. Ananya's affiliation -> must immediately lose access
    const aff = store.doctor_hospital_affiliations.find(
      (a) => a.doctor_id === drAnanya.context.doctor.id && a.hospital_id === sahayadriId
    );
    aff.status = 'REMOVED';
    const revokedDetail = await api(`/doctor/patients/${arjunPatientId}`, { token: drAnanya.token });
    assert.equal(revokedDetail.status, 403);
    const revokedSigned = await api(`/documents/80000000-0000-4000-8000-000000000001/signed-url?type=medical`, {
      token: drAnanya.token,
    });
    assert.equal(revokedSigned.status, 403);
    aff.status = 'ACTIVE';

    // Suspend hospital -> doctor must also be blocked from accessing docs via suspended hospital
    const hosp = store.hospitals.find((h) => h.id === sahayadriId);
    hosp.verification_status = 'SUSPENDED';
    const suspendedDetail = await api(`/doctor/patients/${arjunPatientId}`, { token: drAnanya.token });
    assert.equal(suspendedDetail.status, 403);
    hosp.verification_status = 'VERIFIED';
  }

  console.log('S7. Superadmin OCR via storageService downloadPrivateFileBuffer + hospital doc isolation...');
  {
    const fdHosp = new FormData();
    fdHosp.append('document_type', 'REGISTRATION_CERTIFICATE');
    fdHosp.append(
      'file',
      new Blob(['CLINICAL ESTABLISHMENT CERT: MH-REG-DEMO-2024-8841'], { type: 'text/plain' }),
      'cert.txt'
    );
    const up = await api('/hospital/documents', {
      method: 'POST',
      token: sahayadriAdmin.token,
      body: fdHosp,
    });
    assert.equal(up.status, 201);
    const hospDocId = up.data.document.id;

    const ocrRes = await api(`/superadmin/hospitals/${sahayadriId}/ocr/${hospDocId}`, {
      method: 'POST',
      token: superadmin.token,
    });
    assert.equal(ocrRes.status, 200);
    assert.match(ocrRes.data.document.ocr_text, /MH-REG-DEMO-2024-8841/);

    // Superadmin can get signed URL for hospital doc, but NOT for medical doc
    const saHospUrl = await api(`/documents/${hospDocId}/signed-url?type=hospital`, {
      token: superadmin.token,
    });
    assert.equal(saHospUrl.status, 200);

    const saMedUrl = await api(`/documents/80000000-0000-4000-8000-000000000001/signed-url?type=medical`, {
      token: superadmin.token,
    });
    assert.equal(saMedUrl.status, 403);
  }

  console.log('S8. Wildcard token/code lookup injection blocked by exact equality...');
  {
    const wildDoc = await api('/doctor/invitations/accept', {
      method: 'POST',
      token: drAnanya.token,
      body: { token: 'EVW-DOC-%' },
    });
    assert.equal(wildDoc.status, 404);

    const wildPat = await api('/patient/invitations/accept', {
      method: 'POST',
      token: arjun.token,
      body: { invitation_code: '%' },
    });
    assert.equal(wildPat.status, 404);
  }

  console.log('\nALL STORAGE & RBAC SECURITY REGRESSION TESTS PASSED!');
} finally {
  env.demoMode = true;
  server.close();
  fs.rmSync(testStorePath, { force: true });
}
