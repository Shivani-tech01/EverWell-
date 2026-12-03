import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

/**
 * Seeds the designated Superadmin ONLY inside an isolated temporary test store
 * (never touches server/data/demo-store.json).
 */
export async function seedDesignatedSuperadminForTest({ env, getStore, persistStore }) {
  const store = getStore();
  const targetEmail = env.designatedSuperadminEmail;
  const testPassword = `TestOwner#${crypto.randomBytes(6).toString('hex')}!`;
  const existing = store.profiles.find((p) => (p.email || '').toLowerCase().trim() === targetEmail);
  if (!existing) {
    store.profiles.push({
      id: uuidv4(),
      email: targetEmail,
      password_hash: await bcrypt.hash(testPassword, 6),
      full_name: 'Everwell Platform Owner',
      phone: '',
      role: 'SUPERADMIN',
      preferred_language: 'en',
      avatar_initials: 'EO',
      is_active: true,
      created_at: new Date().toISOString(),
    });
    persistStore();
  }
  return { email: targetEmail, password: testPassword };
}
