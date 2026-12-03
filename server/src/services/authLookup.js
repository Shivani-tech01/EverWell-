import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import {
  getStore,
  getDoctorByProfileId,
  getPatientByProfileId,
  getHospitalByAdminUserId,
} from './store.js';

/**
 * Mode-aware authorization lookup service.
 * - In LIVE mode (DEMO_MODE=false): reads strictly from Supabase PostgreSQL (never local demo store).
 * - In DEMO mode (DEMO_MODE=true): reads from the persisted local demo store.
 */

export async function findProfileById(userId) {
  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, email, full_name, phone, role, preferred_language, avatar_initials, is_active')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new Error(`Supabase profile lookup failed: ${error.message}`);
    return data || null;
  }
  return getStore().profiles.find((p) => p.id === userId) || null;
}

export async function findHospitalByAdminUserId(profileId) {
  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('hospitals')
      .select('*')
      .eq('admin_user_id', profileId)
      .maybeSingle();
    if (error) throw new Error(`Supabase hospital lookup failed: ${error.message}`);
    return data || null;
  }
  return getHospitalByAdminUserId(profileId);
}

export async function findDoctorByProfileId(profileId) {
  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('doctors')
      .select('*')
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) throw new Error(`Supabase doctor lookup failed: ${error.message}`);
    return data || null;
  }
  return getDoctorByProfileId(profileId);
}

export async function findPatientByProfileId(profileId) {
  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('patients')
      .select('*')
      .eq('profile_id', profileId)
      .maybeSingle();
    if (error) throw new Error(`Supabase patient lookup failed: ${error.message}`);
    return data || null;
  }
  return getPatientByProfileId(profileId);
}

/**
 * Returns ONLY doctor-patient assignments where:
 *  1) assignment status === 'ACTIVE'
 *  2) doctor holds an ACTIVE affiliation with assignment.hospital_id
 *  3) assignment.hospital_id has verification_status === 'VERIFIED'
 */
export async function getAuthorizedDoctorAssignments(doctorId, patientId) {
  if (!doctorId || !patientId) return [];

  if (!env.demoMode && supabaseAdmin) {
    const { data: assignments, error: aErr } = await supabaseAdmin
      .from('doctor_patient_assignments')
      .select('*')
      .eq('doctor_id', doctorId)
      .eq('patient_id', patientId)
      .eq('status', 'ACTIVE');
    if (aErr) throw new Error(`Supabase assignment lookup failed: ${aErr.message}`);
    if (!assignments || assignments.length === 0) return [];

    const hospitalIds = [...new Set(assignments.map((a) => a.hospital_id))];

    const [{ data: affiliations, error: affErr }, { data: hospitals, error: hErr }] = await Promise.all([
      supabaseAdmin
        .from('doctor_hospital_affiliations')
        .select('hospital_id, status')
        .eq('doctor_id', doctorId)
        .eq('status', 'ACTIVE')
        .in('hospital_id', hospitalIds),
      supabaseAdmin
        .from('hospitals')
        .select('id, verification_status')
        .eq('verification_status', 'VERIFIED')
        .in('id', hospitalIds),
    ]);

    if (affErr) throw new Error(`Supabase affiliation lookup failed: ${affErr.message}`);
    if (hErr) throw new Error(`Supabase hospital verification lookup failed: ${hErr.message}`);

    const activeAffHospitalIds = new Set((affiliations || []).map((a) => a.hospital_id));
    const verifiedHospitalIds = new Set((hospitals || []).map((h) => h.id));

    return assignments.filter(
      (a) => activeAffHospitalIds.has(a.hospital_id) && verifiedHospitalIds.has(a.hospital_id)
    );
  }

  const store = getStore();
  const assignments = store.doctor_patient_assignments.filter(
    (a) => a.doctor_id === doctorId && a.patient_id === patientId && a.status === 'ACTIVE'
  );
  return assignments.filter((a) => {
    const hasActiveAffiliation = store.doctor_hospital_affiliations.some(
      (aff) => aff.doctor_id === doctorId && aff.hospital_id === a.hospital_id && aff.status === 'ACTIVE'
    );
    const isVerifiedHospital = store.hospitals.some(
      (h) => h.id === a.hospital_id && h.verification_status === 'VERIFIED'
    );
    return hasActiveAffiliation && isVerifiedHospital;
  });
}

export async function findHospitalDocumentById(docId, hospitalId = null) {
  if (!env.demoMode && supabaseAdmin) {
    let query = supabaseAdmin.from('hospital_documents').select('*').eq('id', docId);
    if (hospitalId) query = query.eq('hospital_id', hospitalId);
    const { data, error } = await query.maybeSingle();
    if (error) throw new Error(`Supabase hospital document lookup failed: ${error.message}`);
    return data || null;
  }
  return (
    getStore().hospital_documents.find(
      (d) => d.id === docId && (!hospitalId || d.hospital_id === hospitalId)
    ) || null
  );
}

export async function findMedicalDocumentById(docId) {
  if (!env.demoMode && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('medical_documents')
      .select('*')
      .eq('id', docId)
      .maybeSingle();
    if (error) throw new Error(`Supabase medical document lookup failed: ${error.message}`);
    return data || null;
  }
  return getStore().medical_documents.find((d) => d.id === docId) || null;
}
