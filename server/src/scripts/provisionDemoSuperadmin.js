/**
 * EVERWELL — Safe Explicit Setup Helper for Designated Superadmin in Demo Mode
 *
 * Usage:
 *   Dry-run check (read-only):
 *     node server/src/scripts/provisionDemoSuperadmin.js
 *
 *   Add designated Superadmin to local demo-store.json without overwriting existing data:
 *     $env:DEMO_SUPERADMIN_PASSWORD="YourChosenDemoPassword"
 *     node server/src/scripts/provisionDemoSuperadmin.js --confirm
 *
 * Security rules:
 * - Never resets or deletes existing accounts or records in server/data/demo-store.json.
 * - Never hardcodes passwords or prints passwords to stdout.
 * - Operates ONLY on env.designatedSuperadminEmail (shivanirsingh01@gmail.com).
 */
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { getStore, persistStore } from '../services/store.js';

const confirm = process.argv.includes('--confirm');
const targetEmail = env.designatedSuperadminEmail;

if (!env.demoMode) {
  console.error('[DEMO PROVISION] DEMO_MODE is false. Use provisionSuperadmin.js for Live Supabase.');
  process.exit(1);
}

const store = getStore();
const existing = (store.profiles || []).find((p) => (p.email || '').toLowerCase().trim() === targetEmail);

console.log('[DEMO PROVISION] Inspection summary:');
console.log(
  JSON.stringify(
    {
      designatedEmail: targetEmail,
      existsInDemoStore: Boolean(existing),
      currentRole: existing?.role || null,
      existingProfilesCount: (store.profiles || []).length,
      mode: confirm ? 'EXECUTE (--confirm)' : 'READ-ONLY DRY-RUN',
    },
    null,
    2
  )
);

if (existing && existing.role === 'SUPERADMIN') {
  console.log('[DEMO PROVISION] Designated Superadmin demo account already exists and is preserved.');
  process.exit(0);
}

if (!confirm) {
  console.log('\n[DEMO PROVISION] No changes made. To create it safely without resetting data:');
  console.log('  Set $env:DEMO_SUPERADMIN_PASSWORD="..." (min 8 chars) and re-run with --confirm.');
  process.exit(0);
}

const chosenPassword = String(process.env.DEMO_SUPERADMIN_PASSWORD || '');
if (chosenPassword.length < 8) {
  console.error('[DEMO PROVISION] Set DEMO_SUPERADMIN_PASSWORD (at least 8 characters) before --confirm.');
  process.exit(1);
}

if (existing) {
  console.error('[DEMO PROVISION] Refusing to alter role of an existing account automatically.');
  process.exit(1);
}

const passwordHash = await bcrypt.hash(chosenPassword, 10);
store.profiles.push({
  id: uuidv4(),
  email: targetEmail,
  password_hash: passwordHash,
  full_name: 'Everwell Platform Owner',
  phone: '',
  role: 'SUPERADMIN',
  preferred_language: 'en',
  avatar_initials: 'EO',
  is_active: true,
  created_at: new Date().toISOString(),
});
persistStore();

console.log(`[DEMO PROVISION] Added ${targetEmail} (SUPERADMIN) to demo-store.json without altering existing records.`);
