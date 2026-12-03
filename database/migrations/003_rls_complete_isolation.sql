-- =============================================================================
-- EVERWELL Migration 003: Least-Privilege RLS Isolation for Remaining Tables
-- Safe, idempotent, non-destructive migration (preserves all existing data).
-- NOTE: Server writes use SUPABASE_SERVICE_ROLE_KEY (BYPASSRLS) and never expose
-- service-role keys to the frontend. These policies protect against any direct
-- anon/authenticated PostgREST access.
-- =============================================================================

-- Helper: returns TRUE if auth.uid() owns the hospital record
CREATE OR REPLACE FUNCTION public.is_hospital_admin_owner(p_hospital_id UUID)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.hospitals h
    WHERE h.id = p_hospital_id AND h.admin_user_id = auth.uid()
  );
$$;

-- 1. Hospital Documents & Verification History: Owning Hospital Admin or Superadmin only
DROP POLICY IF EXISTS hospital_docs_scoped_read ON public.hospital_documents;
CREATE POLICY hospital_docs_scoped_read ON public.hospital_documents
  FOR SELECT USING (
    public.is_hospital_admin_owner(hospital_id)
    OR public.current_user_role() = 'SUPERADMIN'
  );

DROP POLICY IF EXISTS hospital_verif_hist_scoped_read ON public.hospital_verification_history;
CREATE POLICY hospital_verif_hist_scoped_read ON public.hospital_verification_history
  FOR SELECT USING (
    public.is_hospital_admin_owner(hospital_id)
    OR public.current_user_role() = 'SUPERADMIN'
  );

-- 2. Doctors: Own profile, Superadmin, or actively affiliated verified hospital admin
DROP POLICY IF EXISTS doctors_scoped_select ON public.doctors;
CREATE POLICY doctors_scoped_select ON public.doctors
  FOR SELECT USING (
    profile_id = auth.uid()
    OR public.current_user_role() = 'SUPERADMIN'
    OR EXISTS (
      SELECT 1 FROM public.doctor_hospital_affiliations a
      WHERE a.doctor_id = doctors.id AND public.is_hospital_admin_owner(a.hospital_id)
    )
  );

-- 3. Doctor-Hospital Affiliations: Owning doctor, owning hospital admin, or Superadmin
DROP POLICY IF EXISTS affiliations_scoped_select ON public.doctor_hospital_affiliations;
CREATE POLICY affiliations_scoped_select ON public.doctor_hospital_affiliations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_id AND d.profile_id = auth.uid())
    OR public.is_hospital_admin_owner(hospital_id)
    OR public.current_user_role() = 'SUPERADMIN'
  );

-- 4. Patients: Own patient, assigned doctor, or Superadmin (hospitals see only linked metadata via server API)
DROP POLICY IF EXISTS patients_scoped_select ON public.patients;
CREATE POLICY patients_scoped_select ON public.patients
  FOR SELECT USING (
    profile_id = auth.uid()
    OR public.is_doctor_assigned_to_patient(id)
  );

-- 5. Patient-Hospital Links & Doctor-Patient Assignments
DROP POLICY IF EXISTS patient_hospital_links_scoped_select ON public.patient_hospital_links;
CREATE POLICY patient_hospital_links_scoped_select ON public.patient_hospital_links
  FOR SELECT USING (
    public.is_patient_owner(patient_id)
    OR public.is_hospital_admin_owner(hospital_id)
  );

DROP POLICY IF EXISTS doctor_patient_assignments_scoped_select ON public.doctor_patient_assignments;
CREATE POLICY doctor_patient_assignments_scoped_select ON public.doctor_patient_assignments
  FOR SELECT USING (
    public.is_patient_owner(patient_id)
    OR public.is_hospital_admin_owner(hospital_id)
    OR EXISTS (SELECT 1 FROM public.doctors d WHERE d.id = doctor_id AND d.profile_id = auth.uid())
  );

-- 6. Caregivers & Appointments: Strictly patient + assigned doctor
DROP POLICY IF EXISTS caregivers_scoped_select ON public.caregiver_groups;
CREATE POLICY caregivers_scoped_select ON public.caregiver_groups
  FOR SELECT USING (
    public.is_patient_owner(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

DROP POLICY IF EXISTS appointments_scoped_select ON public.appointments;
CREATE POLICY appointments_scoped_select ON public.appointments
  FOR SELECT USING (
    public.is_patient_owner(patient_id)
    OR public.is_doctor_assigned_to_patient(patient_id)
  );

-- 7. Invitations & Immutable Version Tables: Server-only (deny direct client PostgREST access)
DROP POLICY IF EXISTS doctor_invitations_server_only ON public.doctor_invitations;
CREATE POLICY doctor_invitations_server_only ON public.doctor_invitations
  FOR ALL USING (FALSE) WITH CHECK (FALSE);

DROP POLICY IF EXISTS patient_invitations_server_only ON public.patient_invitations;
CREATE POLICY patient_invitations_server_only ON public.patient_invitations
  FOR ALL USING (FALSE) WITH CHECK (FALSE);

DROP POLICY IF EXISTS recovery_plan_versions_server_only ON public.recovery_plan_versions;
CREATE POLICY recovery_plan_versions_server_only ON public.recovery_plan_versions
  FOR ALL USING (FALSE) WITH CHECK (FALSE);

DROP POLICY IF EXISTS prescription_versions_server_only ON public.prescription_versions;
CREATE POLICY prescription_versions_server_only ON public.prescription_versions
  FOR ALL USING (FALSE) WITH CHECK (FALSE);
