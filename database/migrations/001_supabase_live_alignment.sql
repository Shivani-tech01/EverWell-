-- =============================================================================
-- EVERWELL Migration 001: Supabase Live Integration Alignment
-- Safe, idempotent, non-destructive migration (preserves all existing data).
-- Run in Supabase Dashboard -> SQL Editor before switching DEMO_MODE=false.
-- =============================================================================

-- 1. Add denormalized document_title to document_chunks for source-linked RAG citations
ALTER TABLE public.document_chunks
  ADD COLUMN IF NOT EXISTS document_title TEXT;

-- Backfill any existing rows safely without overwriting populated titles
UPDATE public.document_chunks dc
SET document_title = md.title
FROM public.medical_documents md
WHERE dc.document_id = md.id
  AND dc.document_title IS NULL;

-- 2. Enforce APPROVED status on patient medical_documents RLS read policy
DROP POLICY IF EXISTS med_docs_patient_read ON public.medical_documents;
CREATE POLICY med_docs_patient_read ON public.medical_documents
  FOR SELECT USING (
    (public.is_patient_owner(patient_id) AND is_patient_visible = TRUE AND status = 'APPROVED')
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

-- 3. Helpful composite indexes for live portal dashboard & RAG queries
CREATE INDEX IF NOT EXISTS idx_doc_chunks_patient_approved
  ON public.document_chunks(patient_id, is_approved);

CREATE INDEX IF NOT EXISTS idx_care_tasks_patient_plan
  ON public.care_tasks(patient_id, recovery_plan_id);

CREATE INDEX IF NOT EXISTS idx_dpa_doctor_patient_status
  ON public.doctor_patient_assignments(doctor_id, patient_id, status);

CREATE INDEX IF NOT EXISTS idx_affiliations_doctor_hospital_status
  ON public.doctor_hospital_affiliations(doctor_id, hospital_id, status);
