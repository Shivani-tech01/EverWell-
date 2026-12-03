import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.join(rootDir, '.env') });

export const DEV_FALLBACK_JWT_SECRET = 'everwell-dev-only-jwt-secret-change-in-production';

function isPlaceholderSecret(val = '') {
  const s = String(val || '').trim();
  if (!s) return true;
  if (s === DEV_FALLBACK_JWT_SECRET) return true;
  if (/replace-with-/i.test(s)) return true;
  return false;
}

export function validateRuntimeConfig(sourceEnv = process.env) {
  const nodeEnv = String(sourceEnv.NODE_ENV || 'development').toLowerCase().trim();
  const isProduction = nodeEnv === 'production';
  const rawDemoMode = String(sourceEnv.DEMO_MODE || '').toLowerCase().trim();
  const explicitLiveMode = rawDemoMode === 'false';
  const supabaseUrl = String(sourceEnv.SUPABASE_URL || '').trim();
  const supabaseAnonKey = String(sourceEnv.SUPABASE_ANON_KEY || '').trim();
  const supabaseServiceRoleKey = String(sourceEnv.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const hasSupabase = Boolean(supabaseUrl && supabaseServiceRoleKey);

  // Never allow explicit DEMO_MODE=false to silently downgrade to Demo Mode
  const demoMode = explicitLiveMode ? false : rawDemoMode === 'true' || !hasSupabase;

  const rawJwtSecret = String(sourceEnv.JWT_SECRET || '').trim();
  if (isProduction || !demoMode) {
    if (isPlaceholderSecret(rawJwtSecret) || rawJwtSecret.length < 32) {
      throw new Error(
        '[CONFIG ERROR] JWT_SECRET must be set to a non-default random secret of at least 32 characters in production or Live Mode.'
      );
    }
  }

  if (!demoMode) {
    const missing = [];
    if (!supabaseUrl) missing.push('SUPABASE_URL');
    if (!supabaseAnonKey) missing.push('SUPABASE_ANON_KEY');
    if (!supabaseServiceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    if (missing.length > 0) {
      throw new Error(
        `[CONFIG ERROR] Live Mode (DEMO_MODE=false) requires: ${missing.join(', ')}.`
      );
    }
    try {
      new URL(supabaseUrl);
    } catch {
      throw new Error('[CONFIG ERROR] SUPABASE_URL must be a valid URL when DEMO_MODE=false.');
    }
  }

  const rawOtpSecret = String(sourceEnv.OTP_SECRET || '').trim();
  if ((isProduction || !demoMode) && rawOtpSecret && isPlaceholderSecret(rawOtpSecret)) {
    throw new Error('[CONFIG ERROR] OTP_SECRET cannot use an example placeholder in production or Live Mode.');
  }

  const jwtSecret = rawJwtSecret || DEV_FALLBACK_JWT_SECRET;
  const otpSecret = !isPlaceholderSecret(rawOtpSecret) ? rawOtpSecret : jwtSecret;

  return {
    nodeEnv,
    isProduction,
    demoMode,
    hasSupabase,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    jwtSecret,
    otpSecret,
  };
}

export function normalizeOrigin(value = '') {
  const raw = String(value || '').trim().replace(/\/+$/, '');
  if (!raw || raw === '*') return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseOriginAllowlist(rawList = '') {
  const origins = [];
  for (const part of String(rawList || '').split(',')) {
    const normalized = normalizeOrigin(part);
    if (normalized && !origins.includes(normalized)) {
      origins.push(normalized);
    }
  }
  return origins;
}

export function compileOriginPattern(pattern = '') {
  const raw = String(pattern || '').trim().replace(/\/+$/, '');
  if (!raw || !raw.includes('*') || !raw.startsWith('https://')) return null;
  const host = raw.slice('https://'.length);
  if (host.includes('/') || host.startsWith('*.')) return null;
  const firstWildcard = host.indexOf('*');
  // Require a specific project prefix (at least 3 chars) and a concrete domain suffix (e.g. .vercel.app)
  if (firstWildcard < 3 || !host.endsWith('.vercel.app')) return null;
  const escaped = host
    .split('*')
    .map((seg) => seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[a-z0-9-]+');
  return new RegExp(`^https://${escaped}$`, 'i');
}

export function isCorsOriginAllowed(origin, { allowedOrigins, allowedPatterns } = {}) {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  const exactList = allowedOrigins || env.corsAllowedOrigins;
  if (exactList.includes(normalized)) return true;
  const patternList = allowedPatterns || env.corsAllowedOriginPatterns;
  return patternList.some((rx) => rx.test(normalized));
}

const validated = validateRuntimeConfig(process.env);
const configuredClientOrigins = parseOriginAllowlist(process.env.CLIENT_ORIGIN || '');
const extraCorsOrigins = parseOriginAllowlist(process.env.CORS_ALLOWED_ORIGINS || '');
const defaultLocalOrigins =
  !validated.isProduction || validated.demoMode ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : [];
const corsAllowedOrigins = [...new Set([...configuredClientOrigins, ...extraCorsOrigins, ...defaultLocalOrigins])];
const corsAllowedOriginPatterns = String(process.env.CORS_ALLOWED_ORIGIN_PATTERNS || '')
  .split(',')
  .map((p) => compileOriginPattern(p))
  .filter(Boolean);

export const env = {
  nodeEnv: validated.nodeEnv,
  isProduction: validated.isProduction,
  port: Number(process.env.PORT || 5000),
  clientOrigin: configuredClientOrigins[0] || 'http://localhost:5173',
  corsAllowedOrigins,
  corsAllowedOriginPatterns,
  jwtSecret: validated.jwtSecret,
  demoMode: validated.demoMode,
  hasSupabase: validated.hasSupabase,
  supabaseUrl: validated.supabaseUrl,
  supabaseAnonKey: validated.supabaseAnonKey,
  supabaseServiceRoleKey: validated.supabaseServiceRoleKey,
  medicalBucket: process.env.SUPABASE_MEDICAL_BUCKET || 'medical-documents',
  hospitalBucket: process.env.SUPABASE_HOSPITAL_BUCKET || 'hospital-documents',
  aiProvider: (process.env.AI_PROVIDER || 'ollama').toLowerCase(),
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  ollamaChatModel: process.env.OLLAMA_CHAT_MODEL || 'llama3.1:8b',
  ollamaEmbedModel: process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
  rateLimitMax: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 400),
  maxUploadSizeBytes: Number(process.env.MAX_UPLOAD_SIZE_MB || 15) * 1024 * 1024,
  signedUrlExpirySeconds: Number(process.env.SIGNED_URL_EXPIRY_SECONDS || 300),
  emailProvider: (process.env.EMAIL_PROVIDER || 'auto').toLowerCase(),
  emailFrom: process.env.EMAIL_FROM || 'Everwell Verification <no-reply@everwell.local>',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  resendApiKey: process.env.RESEND_API_KEY || '',
  otpSecret: validated.otpSecret,
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD || '',
  superadminPassword: process.env.SUPERADMIN_PASSWORD || '',
  designatedSuperadminEmail: (process.env.DESIGNATED_SUPERADMIN_EMAIL || 'shivanirsingh01@gmail.com')
    .toLowerCase()
    .trim(),
  enforceDesignatedSuperadmin: true,
  hospitalOtpTtlMinutes: Math.max(1, Number(process.env.HOSPITAL_OTP_TTL_MINUTES || 5)),
  hospitalOtpMaxAttempts: Math.max(1, Number(process.env.HOSPITAL_OTP_MAX_ATTEMPTS || 5)),
  hospitalOtpResendCooldownSeconds: Math.max(10, Number(process.env.HOSPITAL_OTP_RESEND_COOLDOWN_SECONDS || 60)),
  rootDir,
  serverDir: path.resolve(__dirname, '../..'),
};

export function getConfiguredAdminPassword() {
  if (env.demoMode) {
    return String(env.superadminPassword || env.demoAdminPassword || '');
  }
  return String(env.superadminPassword || '');
}

export function isPasswordOnlySuperadminEnabled() {
  return Boolean(getConfiguredAdminPassword());
}
