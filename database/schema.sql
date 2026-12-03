-- =============================================================================
-- EVERWELL — Hospital-to-Home Recovery Platform
-- PostgreSQL / Supabase Database Schema & Row Level Security (RLS) Policies
-- =============================================================================
-- Note: Review legal, privacy, and security obligations (including Indian DPDP Act
-- and ABDM/DISHA guidance where applicable) before deploying with real patient data.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- ENUMS
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'SUPERADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE hospital_verification_status AS ENUM (
    'PENDING',
    'UNDER_REVIEW',
    'NEEDS_MORE_INFORMATION',
    'VERIFIED',
    'REJECTED',
    'SUSPENDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE affiliation_status AS ENUM ('PENDING_CONFIRMATION', 'ACTIVE', 'REMOVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE invitation_status AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE recovery_plan_status AS ENUM ('DRAFT', 'ACTIVE', 'SUPERSEDED', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE task_status AS ENUM ('PENDING', 'COMPLETED', 'MISSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE task_category AS ENUM ('MEDICATION', 'DIET', 'EXERCISE', 'MONITORING', 'WOUND_CARE', 'FOLLOW_UP');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. PROFILES & USER ROLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY, -- matches auth.users(id) in Supabase
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'PATIENT',
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
  avatar_initials TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- -----------------------------------------------------------------------------
-- 2. HOSPITALS, DOCUMENTS & VERIFICATION HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  registration_number TEXT UNIQUE NOT NULL,
  hfr_id TEXT, -- Optional Health Facility Registry ID (manually verified; no automated gov check)
  facility_type TEXT NOT NULL DEFAULT 'Multi-Specialty Hospital',
  contact_email TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  address_line TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT,
  verification_status hospital_verification_status NOT NULL DEFAULT 'PENDING',
  verification_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hospitals_status ON public.hospitals(verification_status);
CREATE INDEX IF NOT EXISTS idx_hospitals_admin ON public.hospitals(admin_user_id);

CREATE TABLE IF NOT EXISTS public.hospital_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  document_type TEXT NOT NULL, -- REGISTRATION_CERTIFICATE, NABH_CERT, HFR_PROOF, ID_PROOF
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  ocr_text TEXT,
  ocr_confidence NUMERIC(5,2),
  ocr_note TEXT DEFAULT 'OCR extracts text only and does not prove legal document authenticity.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hospital_docs_hospital ON public.hospital_documents(hospital_id);

CREATE TABLE IF NOT EXISTS public.hospital_verification_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  previous_status hospital_verification_status,
  new_status hospital_verification_status NOT NULL,
  reviewer_id UUID REFERENCES public.profiles(id),
  decision_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hosp_verif_history_hospital ON public.hospital_verification_history(hospital_id);

-- -----------------------------------------------------------------------------
-- 3. DOCTORS, MULTI-HOSPITAL AFFILIATIONS & INVITATIONS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.doctors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medical_registration_number TEXT UNIQUE NOT NULL,
  specialization TEXT NOT NULL,
  qualifications TEXT,
  experience_years INTEGER DEFAULT 0 CHECK (experience_years >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.doctor_hospital_affiliations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  department TEXT NOT NULL DEFAULT 'General Medicine',
  status affiliation_status NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  approved_by UUID REFERENCES public.profiles(id),
  approved_at TIMESTAMPTZ,
  removed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, hospital_id)
);

CREATE INDEX IF NOT EXISTS idx_affiliations_doctor ON public.doctor_hospital_affiliations(doctor_id);
CREATE INDEX IF NOT EXISTS idx_affiliations_hospital ON public.doctor_hospital_affiliations(hospital_id);

CREATE TABLE IF NOT EXISTS public.doctor_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  invited_by UUID NOT NULL REFERENCES public.profiles(id),
  doctor_email TEXT NOT NULL,
  doctor_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'General Medicine',
  token TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status invitation_status NOT NULL DEFAULT 'PENDING',
  accepted_by_doctor_id UUID REFERENCES public.doctors(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doctor_invitations_hospital ON public.doctor_invitations(hospital_id);
CREATE INDEX IF NOT EXISTS idx_doctor_invitations_token ON public.doctor_invitations(token);

-- -----------------------------------------------------------------------------
-- 4. PATIENTS, HOSPITAL LINKS, INVITATIONS & DOCTOR ASSIGNMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  date_of_birth DATE,
  gender TEXT,
  blood_group TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  allergies TEXT[] DEFAULT '{}',
  chronic_conditions TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.patient_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  doctor_id UUID REFERENCES public.doctors(id),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  patient_email TEXT,
  patient_phone TEXT,
  patient_name TEXT,
  admission_reference TEXT,
  invitation_code TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status invitation_status NOT NULL DEFAULT 'PENDING',
  accepted_by_patient_id UUID REFERENCES public.patients(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patient_invitations_code ON public.patient_invitations(invitation_code);
CREATE INDEX IF NOT EXISTS idx_patient_invitations_hospital ON public.patient_invitations(hospital_id);

CREATE TABLE IF NOT EXISTS public.patient_hospital_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  admission_reference TEXT,
  discharge_date DATE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISCHARGED', 'REVOKED')),
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(patient_id, hospital_id)
);

CREATE INDEX IF NOT EXISTS idx_patient_hospital_patient ON public.patient_hospital_links(patient_id);
CREATE INDEX IF NOT EXISTS idx_patient_hospital_hospital ON public.patient_hospital_links(hospital_id);

CREATE TABLE IF NOT EXISTS public.doctor_patient_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE CASCADE,
  care_role TEXT NOT NULL DEFAULT 'Primary Recovery Physician',
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'REVOKED')),
  assigned_by UUID REFERENCES public.profiles(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(doctor_id, patient_id, hospital_id)
);

CREATE INDEX IF NOT EXISTS idx_dpa_doctor ON public.doctor_patient_assignments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_dpa_patient ON public.doctor_patient_assignments(patient_id);

-- -----------------------------------------------------------------------------
-- 5. MEDICAL DOCUMENTS & RAG CHUNKS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medical_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
  uploaded_by_doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'DISCHARGE_SUMMARY',
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  extracted_text TEXT,
  extraction_method TEXT, -- pdfjs | tesseract_ocr | plain_text
  ai_provider TEXT, -- ollama | openai_compatible | demo_heuristic
  ocr_confidence NUMERIC(5,2),
  structured_draft_json JSONB,
  status TEXT NOT NULL DEFAULT 'EXTRACTED' CHECK (status IN ('PENDING', 'EXTRACTED', 'APPROVED', 'FAILED')),
  is_patient_visible BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_med_docs_patient ON public.medical_documents(patient_id);
CREATE INDEX IF NOT EXISTS idx_med_docs_doctor ON public.medical_documents(uploaded_by_doctor_id);

CREATE TABLE IF NOT EXISTS public.document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.medical_documents(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  section_title TEXT NOT NULL,
  page_number INTEGER DEFAULT 1,
  content TEXT NOT NULL,
  embedding_json JSONB, -- Compatible with pgvector migration or JSON cosine scoring
  is_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_chunks_document ON public.document_chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_chunks_patient ON public.document_chunks(patient_id);

-- -----------------------------------------------------------------------------
-- 6. RECOVERY PLANS, PRESCRIPTIONS & VERSION HISTORY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recovery_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
  source_document_id UUID REFERENCES public.medical_documents(id),
  title TEXT NOT NULL,
  diagnosis_summary TEXT NOT NULL,
  discharge_date DATE,
  recovery_duration_days INTEGER DEFAULT 30,
  dietary_instructions JSONB NOT NULL DEFAULT '[]'::jsonb,
  activity_restrictions JSONB NOT NULL DEFAULT '[]'::jsonb,
  warning_signs JSONB NOT NULL DEFAULT '[]'::jsonb,
  escalation_instructions TEXT,
  timeline_milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_version INTEGER NOT NULL DEFAULT 1,
  status recovery_plan_status NOT NULL DEFAULT 'DRAFT',
  approved_by_doctor_id UUID REFERENCES public.doctors(id),
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recovery_plans_patient ON public.recovery_plans(patient_id);
CREATE INDEX IF NOT EXISTS idx_recovery_plans_doctor ON public.recovery_plans(doctor_id);
CREATE INDEX IF NOT EXISTS idx_recovery_plans_status ON public.recovery_plans(status);

CREATE TABLE IF NOT EXISTS public.recovery_plan_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_plan_id UUID NOT NULL REFERENCES public.recovery_plans(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot_json JSONB NOT NULL,
  change_reason TEXT NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(recovery_plan_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_plan_id UUID NOT NULL REFERENCES public.recovery_plans(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  medicine_name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  frequency TEXT NOT NULL,
  timing_slots TEXT[] NOT NULL DEFAULT '{}', -- e.g. {'08:00 AM', '08:00 PM'}
  food_relation TEXT DEFAULT 'After food',
  duration_days INTEGER DEFAULT 14,
  instructions TEXT,
  current_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ACTIVE', 'DISCONTINUED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_plan ON public.prescriptions(recovery_plan_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON public.prescriptions(patient_id);

CREATE TABLE IF NOT EXISTS public.prescription_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot_json JSONB NOT NULL,
  change_reason TEXT NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(prescription_id, version_number)
);

-- -----------------------------------------------------------------------------
-- 7. CAREGIVER GROUPS, CARE TASKS & APPOINTMENTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.caregiver_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  caregiver_user_id UUID REFERENCES public.profiles(id),
  caregiver_name TEXT NOT NULL,
  caregiver_email TEXT NOT NULL,
  caregiver_phone TEXT,
  relationship TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('INVITED', 'ACTIVE', 'REVOKED')),
  invite_code TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_caregivers_patient ON public.caregiver_groups(patient_id);

CREATE TABLE IF NOT EXISTS public.care_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_plan_id UUID NOT NULL REFERENCES public.recovery_plans(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  prescription_id UUID REFERENCES public.prescriptions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category task_category NOT NULL DEFAULT 'MEDICATION',
  scheduled_date DATE NOT NULL,
  scheduled_time TEXT NOT NULL,
  status task_status NOT NULL DEFAULT 'PENDING',
  completed_at TIMESTAMPTZ,
  completed_by UUID REFERENCES public.profiles(id),
  assigned_caregiver_id UUID REFERENCES public.caregiver_groups(id) ON DELETE SET NULL,
  handover_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_care_tasks_patient_date ON public.care_tasks(patient_id, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_care_tasks_plan ON public.care_tasks(recovery_plan_id);

CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  doctor_id UUID NOT NULL REFERENCES public.doctors(id) ON DELETE RESTRICT,
  hospital_id UUID NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
  recovery_plan_id UUID REFERENCES public.recovery_plans(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  appointment_type TEXT NOT NULL DEFAULT 'In-Person Follow-up',
  scheduled_at TIMESTAMPTZ NOT NULL,
  location_or_link TEXT,
  preparation_notes TEXT,
  status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'COMPLETED', 'RESCHEDULED', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_patient ON public.appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON public.appointments(doctor_id);

-- -----------------------------------------------------------------------------
-- 8. CHECK-INS, HEALTH MEASUREMENTS, NOTIFICATIONS & AUDIT LOGS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.patient_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  recovery_plan_id UUID REFERENCES public.recovery_plans(id) ON DELETE SET NULL,
  checkin_date DATE NOT NULL DEFAULT CURRENT_DATE,
  mood_rating INTEGER NOT NULL CHECK (mood_rating BETWEEN 1 AND 5),
  pain_level INTEGER NOT NULL CHECK (pain_level BETWEEN 0 AND 10),
  energy_level INTEGER NOT NULL CHECK (energy_level BETWEEN 1 AND 5),
  symptom_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_checkins_patient ON public.patient_checkins(patient_id, checkin_date DESC);

CREATE TABLE IF NOT EXISTS public.health_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  metric_type TEXT NOT NULL CHECK (metric_type IN ('BLOOD_PRESSURE', 'BLOOD_GLUCOSE', 'TEMPERATURE', 'SPO2', 'HEART_RATE', 'WEIGHT')),
  value_primary NUMERIC(8,2) NOT NULL,
  value_secondary NUMERIC(8,2),
  unit TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by UUID REFERENCES public.profiles(id),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_measurements_patient ON public.health_measurements(patient_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'GENERAL', -- MEDICATION | APPOINTMENT | TASK | VERIFICATION | APPROVAL
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_entity_type TEXT,
  related_entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  previous_value JSONB,
  new_value JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON public.audit_logs(created_at DESC);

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

-- -----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) HELPER FUNCTIONS & POLICIES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_doctor_assigned_to_patient(p_patient_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.doctor_patient_assignments dpa
    JOIN public.doctors d ON d.id = dpa.doctor_id
    WHERE d.profile_id = auth.uid()
      AND dpa.patient_id = p_patient_id
      AND dpa.status = 'ACTIVE'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_patient_owner(p_patient_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.id = p_patient_id AND p.profile_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_authorized_caregiver(p_patient_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.caregiver_groups cg
    WHERE cg.patient_id = p_patient_id
      AND cg.caregiver_user_id = auth.uid()
      AND cg.status = 'ACTIVE'
  );
$$;

-- Enable RLS across all sensitive tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_verification_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_hospital_affiliations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_hospital_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctor_patient_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_email_otps ENABLE ROW LEVEL SECURITY;

-- Profiles: users read/update own profile; superadmin reads all; role escalation blocked
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.current_user_role() = 'SUPERADMIN');

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM public.profiles WHERE id = auth.uid()));

-- Hospitals: own admin reads/updates non-verification details; superadmin manages verification
DROP POLICY IF EXISTS hospitals_select ON public.hospitals;
CREATE POLICY hospitals_select ON public.hospitals
  FOR SELECT USING (
    admin_user_id = auth.uid()
    OR public.current_user_role() = 'SUPERADMIN'
    OR verification_status = 'VERIFIED'
  );

DROP POLICY IF EXISTS hospitals_update_admin_no_self_verify ON public.hospitals;
CREATE POLICY hospitals_update_admin_no_self_verify ON public.hospitals
  FOR UPDATE USING (admin_user_id = auth.uid())
  WITH CHECK (
    admin_user_id = auth.uid()
    AND verification_status = (SELECT verification_status FROM public.hospitals WHERE id = hospitals.id)
  );

DROP POLICY IF EXISTS hospitals_superadmin_all ON public.hospitals;
CREATE POLICY hospitals_superadmin_all ON public.hospitals
  FOR ALL USING (public.current_user_role() = 'SUPERADMIN');

-- Medical Documents: STRICTLY patient (approved/visible only) or assigned doctor; NO unrelated hospital access
DROP POLICY IF EXISTS med_docs_patient_read ON public.medical_documents;
CREATE POLICY med_docs_patient_read ON public.medical_documents
  FOR SELECT USING (
    (public.is_patient_owner(patient_id) AND is_patient_visible = TRUE AND status = 'APPROVED')
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS med_docs_doctor_insert ON public.medical_documents;
CREATE POLICY med_docs_doctor_insert ON public.medical_documents
  FOR INSERT WITH CHECK (public.is_doctor_assigned_to_patient(patient_id));

-- Document Chunks: ONLY approved chunks for owning patient or assigned doctor
DROP POLICY IF EXISTS doc_chunks_read ON public.document_chunks;
CREATE POLICY doc_chunks_read ON public.document_chunks
  FOR SELECT USING (
    (public.is_patient_owner(patient_id) AND is_approved = TRUE)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

-- Recovery Plans: Patients only see ACTIVE/COMPLETED plans; Doctors manage drafts & active for assigned patients
DROP POLICY IF EXISTS recovery_plans_select ON public.recovery_plans;
CREATE POLICY recovery_plans_select ON public.recovery_plans
  FOR SELECT USING (
    (public.is_patient_owner(patient_id) AND status IN ('ACTIVE', 'COMPLETED'))
    OR (public.is_authorized_caregiver(patient_id) AND status IN ('ACTIVE', 'COMPLETED'))
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS recovery_plans_doctor_write ON public.recovery_plans;
CREATE POLICY recovery_plans_doctor_write ON public.recovery_plans
  FOR ALL USING (public.is_doctor_assigned_to_patient(patient_id))
  WITH CHECK (public.is_doctor_assigned_to_patient(patient_id));

-- Prescriptions: Patients read ACTIVE prescriptions only; CANNOT insert/update dosages
DROP POLICY IF EXISTS prescriptions_select ON public.prescriptions;
CREATE POLICY prescriptions_select ON public.prescriptions
  FOR SELECT USING (
    (public.is_patient_owner(patient_id) AND status = 'ACTIVE')
    OR (public.is_authorized_caregiver(patient_id) AND status = 'ACTIVE')
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS prescriptions_doctor_write ON public.prescriptions;
CREATE POLICY prescriptions_doctor_write ON public.prescriptions
  FOR ALL USING (public.is_doctor_assigned_to_patient(patient_id))
  WITH CHECK (public.is_doctor_assigned_to_patient(patient_id));

-- Care Tasks: Patient & caregiver can read and update completion status; Doctor has read/write for assigned patient
DROP POLICY IF EXISTS care_tasks_select ON public.care_tasks;
CREATE POLICY care_tasks_select ON public.care_tasks
  FOR SELECT USING (
    public.is_patient_owner(patient_id)
    OR public.is_authorized_caregiver(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS care_tasks_update_patient ON public.care_tasks;
CREATE POLICY care_tasks_update_patient ON public.care_tasks
  FOR UPDATE USING (
    public.is_patient_owner(patient_id)
    OR public.is_authorized_caregiver(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

-- Check-ins & Measurements: Patient owns; Assigned doctor reads
DROP POLICY IF EXISTS checkins_access ON public.patient_checkins;
CREATE POLICY checkins_access ON public.patient_checkins
  FOR ALL USING (
    public.is_patient_owner(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS measurements_access ON public.health_measurements;
CREATE POLICY measurements_access ON public.health_measurements
  FOR ALL USING (
    public.is_patient_owner(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

-- Notifications: Strictly per user
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL USING (user_id = auth.uid());

-- Audit Logs: Read-only for Superadmin; append-only via server service role
DROP POLICY IF EXISTS audit_logs_superadmin_read ON public.audit_logs;
CREATE POLICY audit_logs_superadmin_read ON public.audit_logs
  FOR SELECT USING (public.current_user_role() = 'SUPERADMIN');
