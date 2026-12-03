import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { createInitialDemoData } from './demoSeed.js';

function getStorePath() {
  return process.env.EVERWELL_DEMO_STORE_PATH
    ? path.resolve(process.env.EVERWELL_DEMO_STORE_PATH)
    : path.join(env.serverDir, 'data', 'demo-store.json');
}

let memoryStore = null;
let loadedStorePath = null;
let loadedStoreMtimeMs = null;
let loadedStoreSize = null;

function ensureStoreLoaded() {
  const targetPath = getStorePath();
  const exists = fs.existsSync(targetPath);
  const stat = exists ? fs.statSync(targetPath) : null;
  const diskMtimeMs = stat ? stat.mtimeMs : null;
  const diskSize = stat ? stat.size : null;

  if (
    memoryStore &&
    loadedStorePath === targetPath &&
    (stat === null || (diskMtimeMs === loadedStoreMtimeMs && diskSize === loadedStoreSize))
  ) {
    return memoryStore;
  }

  if (exists) {
    try {
      const raw = fs.readFileSync(targetPath, 'utf8');
      memoryStore = JSON.parse(raw);
      if (!Array.isArray(memoryStore.hospital_email_otps)) {
        memoryStore.hospital_email_otps = [];
      }
      loadedStorePath = targetPath;
      loadedStoreMtimeMs = diskMtimeMs;
      loadedStoreSize = diskSize;
      return memoryStore;
    } catch (err) {
      if (memoryStore && loadedStorePath === targetPath) {
        console.warn('Demo store reload failed, keeping active in-memory store:', err.message);
        return memoryStore;
      }
      console.warn('Demo store read failed, re-seeding:', err.message);
    }
  }

  memoryStore = createInitialDemoData();
  persistStore();
  return memoryStore;
}

export function getStore() {
  if (!env.demoMode) {
    throw new Error('Local demo store access is disabled when running in LIVE Supabase mode.');
  }
  return ensureStoreLoaded();
}

export function persistStore() {
  if (!env.demoMode) {
    throw new Error('Local demo store persistence is disabled when running in LIVE Supabase mode.');
  }
  if (!memoryStore) return;
  const targetPath = getStorePath();
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const payload = JSON.stringify(memoryStore, null, 2);
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      fs.writeFileSync(targetPath, payload, 'utf8');
      const stat = fs.statSync(targetPath);
      loadedStorePath = targetPath;
      loadedStoreMtimeMs = stat.mtimeMs;
      loadedStoreSize = stat.size;
      return;
    } catch (err) {
      lastErr = err;
      if (err?.code !== 'EBUSY' && err?.code !== 'EPERM') throw err;
      const until = Date.now() + 25;
      while (Date.now() < until) {
        // short backoff for Windows file sync locks
      }
    }
  }
  throw lastErr;
}

export function resetDemoStore() {
  memoryStore = createInitialDemoData();
  persistStore();
  return memoryStore;
}

export function reloadDemoStoreFromDisk() {
  memoryStore = null;
  loadedStorePath = null;
  loadedStoreMtimeMs = null;
  loadedStoreSize = null;
  return ensureStoreLoaded();
}

export function recordAuditLog({
  actorUserId = null,
  actorRole = 'SYSTEM',
  action,
  entityType,
  entityId = null,
  previousValue = null,
  newValue = null,
  reason = '',
}) {
  const store = getStore();
  const entry = {
    id: uuidv4(),
    actor_user_id: actorUserId,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: entityId,
    previous_value: previousValue,
    new_value: newValue,
    reason,
    created_at: new Date().toISOString(),
  };
  if (!env.demoMode && supabaseAdmin) {
    supabaseAdmin
      .from('audit_logs')
      .insert(entry)
      .then(({ error }) => {
        if (error) console.error('[Everwell Audit Log Supabase Insert Error]', error.message);
      });
    return entry;
  }

  store.audit_logs.unshift(entry);
  persistStore();
  return entry;
}

export function createNotification({
  userId,
  category = 'GENERAL',
  title,
  message,
  relatedEntityType = null,
  relatedEntityId = null,
}) {
  const store = getStore();
  const notif = {
    id: uuidv4(),
    user_id: userId,
    category,
    title,
    message,
    related_entity_type: relatedEntityType,
    related_entity_id: relatedEntityId,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  persistStore();
  return notif;
}

export function getDoctorByProfileId(profileId) {
  return getStore().doctors.find((d) => d.profile_id === profileId) || null;
}

export function getPatientByProfileId(profileId) {
  return getStore().patients.find((p) => p.profile_id === profileId) || null;
}

export function getHospitalByAdminUserId(profileId) {
  return getStore().hospitals.find((h) => h.admin_user_id === profileId) || null;
}

export function isDoctorAssignedToPatient(doctorId, patientId) {
  return getStore().doctor_patient_assignments.some(
    (a) => a.doctor_id === doctorId && a.patient_id === patientId && a.status === 'ACTIVE'
  );
}

export function calculateRecoveryAdherence(patientId) {
  const tasks = getStore().care_tasks.filter((t) => t.patient_id === patientId);
  if (tasks.length === 0) {
    return {
      totalTasks: 0,
      completedTasks: 0,
      missedTasks: 0,
      pendingTasks: 0,
      adherencePercent: 0,
      disclaimer: 'Task completion percentage reflects scheduled activity adherence only and is not a clinical recovery score.',
    };
  }
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED').length;
  const missedTasks = tasks.filter((t) => t.status === 'MISSED').length;
  const pendingTasks = tasks.filter((t) => t.status === 'PENDING').length;
  const adherencePercent = Math.round((completedTasks / tasks.length) * 100);
  return {
    totalTasks: tasks.length,
    completedTasks,
    missedTasks,
    pendingTasks,
    adherencePercent,
    disclaimer: 'Task completion percentage reflects scheduled activity adherence only and is not a clinical recovery score.',
  };
}
