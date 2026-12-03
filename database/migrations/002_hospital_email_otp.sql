-- =============================================================================
-- EVERWELL Migration 002: Secure Hospital Email OTP Verification
-- Safe, idempotent, non-destructive migration (preserves all existing data).
-- Run in Supabase Dashboard -> SQL Editor before enabling live Hospital Email OTP.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.hospital_email_otps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  admin_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'HOSPITAL_EMAIL_VERIFICATION',
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hospital_email_otps_hospital_created
  ON public.hospital_email_otps(hospital_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_hospital_email_otps_email_created
  ON public.hospital_email_otps(email, created_at DESC);

ALTER TABLE public.hospital_email_otps ENABLE ROW LEVEL SECURITY;

-- Server-only access via service role (supabaseAdmin). Deny direct anon/authenticated reads.
DROP POLICY IF EXISTS hospital_email_otps_no_direct_access ON public.hospital_email_otps;
CREATE POLICY hospital_email_otps_no_direct_access ON public.hospital_email_otps
  FOR ALL USING (FALSE) WITH CHECK (FALSE);
