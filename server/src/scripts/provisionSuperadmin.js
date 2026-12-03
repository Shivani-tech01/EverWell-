/**
 * EVERWELL — Controlled CLI Provisioning for Exclusive Designated Superadmin
 *
 * Usage:
 *   Dry-run check (read-only):  node server/src/scripts/provisionSuperadmin.js
 *   Execute provisioning:       node server/src/scripts/provisionSuperadmin.js --confirm
 *
 * Security rules:
 * - Never exposed as an HTTP route or public signup path.
 * - Operates ONLY on env.designatedSuperadminEmail (shivanirsingh01@gmail.com).
 * - Never creates duplicate Auth users and never alters any other user's role.
 * - Never hardcodes a password; sends Supabase invite or generates a one-time recovery setup link.
 */
import crypto from 'node:crypto';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';

const confirm = process.argv.includes('--confirm');
const targetEmail = env.designatedSuperadminEmail;

if (!env.hasSupabase || !supabaseAdmin) {
  console.error('[PROVISION] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');
  process.exit(1);
}

async function findAuthUserByEmail(email) {
  let page = 1;
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Auth listUsers failed: ${error.message}`);
    const users = data?.users || [];
    const match = users.find((u) => (u.email || '').toLowerCase().trim() === email);
    if (match) return match;
    if (users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  const existingAuth = await findAuthUserByEmail(targetEmail);
  const { data: existingProfile, error: profErr } = await supabaseAdmin
    .from('profiles')
    .select('id, email, role, is_active')
    .ilike('email', targetEmail)
    .maybeSingle();
  if (profErr) throw new Error(`Profile lookup failed: ${profErr.message}`);

  console.log('[PROVISION] Dry-run / Pre-check summary:');
  console.log(
    JSON.stringify(
      {
        designatedEmail: targetEmail,
        authUserExists: Boolean(existingAuth),
        profileExists: Boolean(existingProfile),
        profileRole: existingProfile?.role || null,
        idsMatch: Boolean(existingAuth && existingProfile && existingAuth.id === existingProfile.id),
        mode: confirm ? 'EXECUTE (--confirm)' : 'READ-ONLY DRY-RUN',
      },
      null,
      2
    )
  );

  if (existingAuth && existingProfile && existingProfile.role === 'SUPERADMIN' && existingAuth.id === existingProfile.id) {
    console.log('[PROVISION] Designated Superadmin is already properly provisioned and preserved.');
    return;
  }

  if (!confirm) {
    console.log('\n[PROVISION] Re-run with --confirm to apply controlled provisioning for this account.');
    return;
  }

  let userId = existingAuth?.id || null;
  let setupMethod = 'existing_auth';

  if (!userId) {
    // Attempt invite email first; fallback to random unshared password + one-time recovery link if invite mailer unavailable
    const { data: invited, error: inviteErr } = await supabaseAdmin.auth.admin.inviteUserByEmail(targetEmail, {
      redirectTo: `${env.clientOrigin}/login`,
      data: { full_name: 'Everwell Platform Owner' },
    });

    if (!inviteErr && invited?.user?.id) {
      userId = invited.user.id;
      setupMethod = 'supabase_invite_email';
    } else {
      const randomUnsharedSecret = crypto.randomBytes(32).toString('hex');
      const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: targetEmail,
        password: randomUnsharedSecret,
        email_confirm: true,
        user_metadata: { full_name: 'Everwell Platform Owner' },
      });
      if (createErr || !created?.user?.id) {
        throw new Error(`Unable to provision Auth user: ${createErr?.message || inviteErr?.message}`);
      }
      userId = created.user.id;
      setupMethod = 'one_time_recovery_link';
    }
  }

  if (!existingProfile) {
    const { error: insErr } = await supabaseAdmin.from('profiles').insert({
      id: userId,
      email: targetEmail,
      full_name: 'Everwell Platform Owner',
      phone: '',
      role: 'SUPERADMIN',
      preferred_language: 'en',
      avatar_initials: 'EO',
      is_active: true,
      created_at: new Date().toISOString(),
    });
    if (insErr) throw new Error(`Failed to insert Superadmin profile: ${insErr.message}`);
  } else if (existingProfile.id !== userId) {
    throw new Error('Profile ID mismatch with Auth user; aborting without modifying existing records.');
  } else if (existingProfile.role !== 'SUPERADMIN') {
    const { error: updErr } = await supabaseAdmin
      .from('profiles')
      .update({ role: 'SUPERADMIN', is_active: true, updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (updErr) throw new Error(`Failed to update designated profile role: ${updErr.message}`);
  }

  await supabaseAdmin.from('audit_logs').insert({
    id: uuidv4(),
    actor_user_id: userId,
    actor_role: 'SUPERADMIN',
    action: 'SUPERADMIN_PROVISIONED',
    entity_type: 'profile',
    entity_id: userId,
    new_value: { role: 'SUPERADMIN', setupMethod },
    reason: 'Controlled CLI provisioning of exclusive designated Superadmin account.',
    created_at: new Date().toISOString(),
  });

  if (setupMethod === 'one_time_recovery_link') {
    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: targetEmail,
      options: { redirectTo: `${env.clientOrigin}/login` },
    });
    if (linkErr) {
      console.warn(`[PROVISION] Account created, but recovery link generation failed: ${linkErr.message}`);
      console.log('[PROVISION] Use Supabase Dashboard -> Authentication -> Users -> Send password recovery.');
    } else {
      console.log('\n[PROVISION] Open this one-time password setup link securely in your browser:');
      console.log(linkData?.properties?.action_link || 'Check Supabase Dashboard -> Authentication -> Users');
    }
  } else if (setupMethod === 'supabase_invite_email') {
    console.log('\n[PROVISION] Invitation email sent via Supabase Auth. Complete password setup via the inbox link.');
  }
}

main().catch((err) => {
  console.error('[PROVISION] ERROR:', err.message);
  process.exit(1);
});
