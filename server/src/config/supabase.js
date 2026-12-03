import { createClient } from '@supabase/supabase-js';
import { env, isPasswordOnlySuperadminEnabled } from './env.js';
import { getEmailIntegrationStatus } from '../services/emailService.js';

export const supabaseAdmin = env.hasSupabase
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    })
  : null;

/**
 * Shared read-only anonymous client (never call signInWithPassword on this singleton).
 */
export const supabaseAnon =
  env.supabaseUrl && env.supabaseAnonKey
    ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      })
    : null;

/**
 * Creates an isolated, ephemeral Supabase anonymous client for a single login/register request.
 * Prevents concurrent server-side signInWithPassword calls from mutating shared session state.
 */
export function createEphemeralAnonClient() {
  if (!env.supabaseUrl || !env.supabaseAnonKey) return null;
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

export async function checkOllamaAvailability() {
  if (env.aiProvider === 'demo') return { available: false, reason: 'AI_PROVIDER set to demo' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${env.ollamaBaseUrl.replace(/\/$/, '')}/api/tags`, {
      signal: controller.signal,
    });
    return { available: res.ok, model: env.ollamaChatModel };
  } catch {
    return { available: false, reason: 'Ollama endpoint not reachable locally' };
  } finally {
    clearTimeout(timer);
  }
}

export async function getIntegrationStatus() {
  const ollama = await checkOllamaAvailability();
  return {
    mode: env.demoMode ? 'DEMO_MODE' : 'LIVE_SUPABASE',
    adminLoginAvailable: isPasswordOnlySuperadminEnabled(),
    database: {
      configured: env.hasSupabase && !env.demoMode,
      provider: env.hasSupabase && !env.demoMode ? 'Supabase PostgreSQL' : 'Local Persisted Demo Store (Fictional Data)',
    },
    storage: {
      configured: env.hasSupabase && !env.demoMode,
      provider: env.hasSupabase && !env.demoMode ? 'Private Supabase Storage' : 'Private Local Signed-Token Storage (Demo)',
    },
    ai: {
      provider: ollama.available ? env.aiProvider : 'demo_fallback',
      configuredProvider: env.aiProvider,
      llmConnected: ollama.available,
      note: ollama.available
        ? `Connected to ${env.aiProvider} (${env.ollamaChatModel})`
        : 'Ollama / external LLM is not running; using transparent local clinical parser and grounded document retrieval.',
    },
    governmentVerification: {
      configured: false,
      note: 'Manual Superadmin review only. No automated government HFR/registry API is connected.',
    },
    email: getEmailIntegrationStatus(),
  };
}
