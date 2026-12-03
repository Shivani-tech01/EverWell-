import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import { getStore, persistStore } from '../services/store.js';

export function isLiveSupabaseDb() {
  return Boolean(!env.demoMode && supabaseAdmin);
}

// Columns that exist only in local demo JSON and must never be sent to Supabase PostgreSQL
const DEMO_ONLY_COLUMNS = {
  profiles: new Set(['password_hash']),
};

function sanitizeForSupabase(table, record) {
  const disallowed = DEMO_ONLY_COLUMNS[table];
  const cleaned = {};
  for (const [k, v] of Object.entries(record || {})) {
    if (v === undefined) continue;
    if (disallowed && disallowed.has(k)) continue;
    cleaned[k] = v;
  }
  return cleaned;
}

/**
 * Escapes PostgreSQL ILIKE pattern metacharacters (\, %, _) so user input
 * cannot inject wildcard matches into case-insensitive lookups.
 */
export function escapeIlikePattern(value) {
  return String(value ?? '').replace(/[\\%_]/g, '\\$&');
}

function matchesFilters(row, filters = {}, inFilters = {}, ilikeFilters = {}) {
  for (const [key, val] of Object.entries(filters)) {
    if (val === undefined) continue;
    if (row[key] !== val) return false;
  }
  for (const [key, arr] of Object.entries(inFilters)) {
    if (!Array.isArray(arr)) continue;
    if (!arr.includes(row[key])) return false;
  }
  for (const [key, val] of Object.entries(ilikeFilters)) {
    if (val === undefined) continue;
    if (String(row[key] || '').toLowerCase() !== String(val).toLowerCase()) return false;
  }
  return true;
}

function sortLocalRows(rows, orderBy, ascending = true) {
  if (!orderBy) return rows;
  return [...rows].sort((a, b) => {
    const av = a[orderBy];
    const bv = b[orderBy];
    if (av == null && bv == null) return 0;
    if (av == null) return ascending ? -1 : 1;
    if (bv == null) return ascending ? 1 : -1;
    if (typeof av === 'number' && typeof bv === 'number') {
      return ascending ? av - bv : bv - av;
    }
    return ascending
      ? String(av).localeCompare(String(bv))
      : String(bv).localeCompare(String(av));
  });
}

export async function selectRows(
  table,
  { filters = {}, inFilters = {}, ilikeFilters = {}, orderBy = null, ascending = true, limit = null, range = null } = {}
) {
  if (isLiveSupabaseDb()) {
    let query = supabaseAdmin.from(table).select('*');
    for (const [key, val] of Object.entries(filters)) {
      if (val === undefined) continue;
      if (val === null) query = query.is(key, null);
      else query = query.eq(key, val);
    }
    for (const [key, arr] of Object.entries(inFilters)) {
      if (!Array.isArray(arr)) continue;
      if (arr.length === 0) return [];
      query = query.in(key, arr);
    }
    for (const [key, val] of Object.entries(ilikeFilters)) {
      if (val === undefined) continue;
      query = query.ilike(key, escapeIlikePattern(val));
    }
    if (orderBy) {
      query = query.order(orderBy, { ascending });
    }
    if (range && typeof range.from === 'number' && typeof range.to === 'number') {
      query = query.range(range.from, range.to);
    } else if (typeof limit === 'number') {
      query = query.limit(limit);
    }
    const { data, error } = await query;
    if (error) throw new Error(`Supabase select(${table}) failed: ${error.message}`);
    return data || [];
  }

  const store = getStore();
  let rows = (store[table] || []).filter((r) => matchesFilters(r, filters, inFilters, ilikeFilters));
  rows = sortLocalRows(rows, orderBy, ascending);
  if (range && typeof range.from === 'number' && typeof range.to === 'number') {
    return rows.slice(range.from, range.to + 1);
  }
  if (typeof limit === 'number') {
    return rows.slice(0, limit);
  }
  return rows;
}

export async function selectOne(table, filters = {}, ilikeFilters = {}) {
  const rows = await selectRows(table, { filters, ilikeFilters, limit: 1 });
  return rows[0] || null;
}

export async function countRows(table, { filters = {} } = {}) {
  if (isLiveSupabaseDb()) {
    let query = supabaseAdmin.from(table).select('id', { count: 'exact', head: true });
    for (const [key, val] of Object.entries(filters)) {
      if (val === undefined) continue;
      if (val === null) query = query.is(key, null);
      else query = query.eq(key, val);
    }
    const { count, error } = await query;
    if (error) throw new Error(`Supabase count(${table}) failed: ${error.message}`);
    return count || 0;
  }
  const store = getStore();
  return (store[table] || []).filter((r) => matchesFilters(r, filters)).length;
}

export async function insertRow(table, record, { prepend = false } = {}) {
  const withId = {
    id: record.id || uuidv4(),
    ...record,
  };

  if (isLiveSupabaseDb()) {
    const payload = sanitizeForSupabase(table, withId);
    const { data, error } = await supabaseAdmin.from(table).insert(payload).select().single();
    if (error) throw new Error(`Supabase insert(${table}) failed: ${error.message}`);
    return data;
  }

  const store = getStore();
  if (!Array.isArray(store[table])) store[table] = [];
  if (prepend) store[table].unshift(withId);
  else store[table].push(withId);
  persistStore();
  return withId;
}

export async function insertRows(table, records = []) {
  if (!records.length) return [];
  const withIds = records.map((r) => ({ id: r.id || uuidv4(), ...r }));

  if (isLiveSupabaseDb()) {
    const payload = withIds.map((r) => sanitizeForSupabase(table, r));
    const { data, error } = await supabaseAdmin.from(table).insert(payload).select();
    if (error) throw new Error(`Supabase batch insert(${table}) failed: ${error.message}`);
    return data || [];
  }

  const store = getStore();
  if (!Array.isArray(store[table])) store[table] = [];
  store[table].push(...withIds);
  persistStore();
  return withIds;
}

export async function updateRows(table, filters = {}, patch = {}) {
  if (isLiveSupabaseDb()) {
    const payload = sanitizeForSupabase(table, patch);
    let query = supabaseAdmin.from(table).update(payload);
    for (const [key, val] of Object.entries(filters)) {
      if (val === undefined) continue;
      if (val === null) query = query.is(key, null);
      else query = query.eq(key, val);
    }
    const { data, error } = await query.select();
    if (error) throw new Error(`Supabase update(${table}) failed: ${error.message}`);
    return data || [];
  }

  const store = getStore();
  const updated = [];
  for (const row of store[table] || []) {
    if (matchesFilters(row, filters)) {
      Object.assign(row, patch);
      updated.push(row);
    }
  }
  if (updated.length > 0) persistStore();
  return updated;
}

export async function updateById(table, id, patch = {}) {
  const rows = await updateRows(table, { id }, patch);
  return rows[0] || null;
}

export async function deleteRows(table, filters = {}) {
  if (isLiveSupabaseDb()) {
    let query = supabaseAdmin.from(table).delete();
    for (const [key, val] of Object.entries(filters)) {
      if (val === undefined) continue;
      query = query.eq(key, val);
    }
    const { error } = await query;
    if (error) throw new Error(`Supabase delete(${table}) failed: ${error.message}`);
    return true;
  }

  const store = getStore();
  const before = (store[table] || []).length;
  store[table] = (store[table] || []).filter((r) => !matchesFilters(r, filters));
  if (store[table].length !== before) persistStore();
  return true;
}

export async function createNotificationRecord({
  userId,
  category = 'GENERAL',
  title,
  message,
  relatedEntityType = null,
  relatedEntityId = null,
}) {
  return insertRow(
    'notifications',
    {
      user_id: userId,
      category,
      title,
      message,
      related_entity_type: relatedEntityType,
      related_entity_id: relatedEntityId,
      is_read: false,
      created_at: new Date().toISOString(),
    },
    { prepend: true }
  );
}

export async function recordAuditLogEntry({
  actorUserId = null,
  actorRole = 'SYSTEM',
  action,
  entityType,
  entityId = null,
  previousValue = null,
  newValue = null,
  reason = '',
}) {
  return insertRow(
    'audit_logs',
    {
      actor_user_id: actorUserId,
      actor_role: actorRole,
      action,
      entity_type: entityType,
      entity_id: entityId,
      previous_value: previousValue,
      new_value: newValue,
      reason,
      created_at: new Date().toISOString(),
    },
    { prepend: true }
  );
}

export function computeAdherenceMetrics(tasks = []) {
  if (!tasks.length) {
    return {
      totalTasks: 0,
      completedTasks: 0,
      missedTasks: 0,
      pendingTasks: 0,
      adherencePercent: 0,
      disclaimer:
        'Task completion percentage reflects scheduled activity adherence only and is not a clinical recovery score.',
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
    disclaimer:
      'Task completion percentage reflects scheduled activity adherence only and is not a clinical recovery score.',
  };
}
