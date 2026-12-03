-- =============================================================================
-- EVERWELL — Fictional Development Seed Data (Supabase PostgreSQL)
-- =============================================================================
-- ALL NAMES, REGISTRATION NUMBERS, MEDICAL RECORDS AND CONTACTS ARE 100% FICTIONAL.
-- Before executing in Supabase SQL Editor, create matching auth.users accounts or
-- adapt the profile UUIDs below to your Supabase Auth user IDs.

-- 1. Profiles (1 Superadmin, 2 Hospital Admins, 3 Doctors, 4 Patients)
INSERT INTO public.profiles (id, email, full_name, phone, role, preferred_language, avatar_initials) VALUES
  ('10000000-0000-4000-8000-000000000001', 'superadmin@everwell.demo', 'Kavita Deshmukh', '+91-9800000001', 'SUPERADMIN', 'en', 'KD'),
  ('20000000-0000-4000-8000-000000000001', 'admin@sahayadri.demo', 'Rajeshwari Kulkarni', '+91-9800000101', 'HOSPITAL_ADMIN', 'en', 'RK'),
  ('20000000-0000-4000-8000-000000000002', 'admin@narmadacare.demo', 'Vikramaditya Joshi', '+91-9800000102', 'HOSPITAL_ADMIN', 'en', 'VJ'),
  ('30000000-0000-4000-8000-000000000001', 'dr.ananya@everwell.demo', 'Dr. Ananya Rao', '+91-9800000201', 'DOCTOR', 'en', 'AR'),
  ('30000000-0000-4000-8000-000000000002', 'dr.siddharth@everwell.demo', 'Dr. Siddharth Menon', '+91-9800000202', 'DOCTOR', 'en', 'SM'),
  ('30000000-0000-4000-8000-000000000003', 'dr.meera@everwell.demo', 'Dr. Meera Nair', '+91-9800000203', 'DOCTOR', 'en', 'MN'),
  ('40000000-0000-4000-8000-000000000001', 'arjun.verma@everwell.demo', 'Arjun Verma', '+91-9800000301', 'PATIENT', 'en', 'AV'),
  ('40000000-0000-4000-8000-000000000002', 'sunita.sharma@everwell.demo', 'Sunita Sharma', '+91-9800000302', 'PATIENT', 'hi', 'SS'),
  ('40000000-0000-4000-8000-000000000003', 'rohan.iyer@everwell.demo', 'Rohan Iyer', '+91-9800000303', 'PATIENT', 'en', 'RI'),
  ('40000000-0000-4000-8000-000000000004', 'fatima.khan@everwell.demo', 'Fatima Khan', '+91-9800000304', 'PATIENT', 'en', 'FK')
ON CONFLICT (id) DO NOTHING;

-- 2. Hospitals (1 Verified, 1 Under Review for live verification demo)
INSERT INTO public.hospitals (
  id, admin_user_id, name, registration_number, hfr_id, facility_type,
  contact_email, contact_phone, email_verified, phone_verified,
  address_line, city, state, pincode, verification_status, verified_by, verified_at
) VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Sahayadri Heart & Multispecialty Hospital',
    'MH-REG-DEMO-2024-8841',
    'IN-HFR-DEMO-00921',
    'Tertiary Cardiac & Multispecialty',
    'admin@sahayadri.demo',
    '+91-20-55501010',
    TRUE, TRUE,
    '42 Baner Healthcare Corridor', 'Pune', 'Maharashtra', '411045',
    'VERIFIED',
    '10000000-0000-4000-8000-000000000001',
    NOW() - INTERVAL '14 days'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000002',
    'Narmada Care Orthopedic & General Hospital',
    'MP-REG-DEMO-2025-4419',
    'IN-HFR-DEMO-01482',
    'Orthopedic & Surgical Care',
    'admin@narmadacare.demo',
    '+91-731-55502020',
    TRUE, TRUE,
    '18 Vijay Nagar Medical Square', 'Indore', 'Madhya Pradesh', '452010',
    'UNDER_REVIEW',
    NULL,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Doctors (3 doctors; Dr. Ananya Rao affiliated with multiple hospitals)
INSERT INTO public.doctors (id, profile_id, medical_registration_number, specialization, qualifications, experience_years) VALUES
  ('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'MMC-DEMO-48120', 'Cardiology & Post-Surgical Recovery', 'MD, DM (Cardiology)', 12),
  ('60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'KMC-DEMO-59211', 'Orthopedic Rehabilitation', 'MS (Orthopedics)', 9),
  ('60000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 'TMC-DEMO-61344', 'Internal Medicine & Endocrinology', 'MD (Internal Medicine)', 10)
ON CONFLICT (id) DO NOTHING;

-- 4. Multi-hospital affiliations
INSERT INTO public.doctor_hospital_affiliations (doctor_id, hospital_id, department, status, approved_by, approved_at) VALUES
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Cardiology', 'ACTIVE', '20000000-0000-4000-8000-000000000001', NOW() - INTERVAL '10 days'),
  ('60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 'Orthopedics', 'ACTIVE', '20000000-0000-4000-8000-000000000001', NOW() - INTERVAL '8 days'),
  ('60000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001', 'Internal Medicine', 'ACTIVE', '20000000-0000-4000-8000-000000000001', NOW() - INTERVAL '6 days')
ON CONFLICT DO NOTHING;

-- 5. Patients (4 fictional patients)
INSERT INTO public.patients (id, profile_id, date_of_birth, gender, blood_group, emergency_contact_name, emergency_contact_phone, allergies, chronic_conditions) VALUES
  ('70000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '1968-05-14', 'Male', 'B+', 'Priya Verma (Daughter)', '+91-9800000401', ARRAY['Penicillin'], ARRAY['Hypertension', 'Coronary Artery Disease']),
  ('70000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', '1959-11-22', 'Female', 'O+', 'Amit Sharma (Son)', '+91-9800000402', ARRAY['Sulfa drugs'], ARRAY['Osteoarthritis', 'Type 2 Diabetes']),
  ('70000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000003', '1984-03-09', 'Male', 'A+', 'Sneha Iyer (Spouse)', '+91-9800000403', ARRAY[]::TEXT[], ARRAY['Asthma']),
  ('70000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000004', '1976-08-30', 'Female', 'AB+', 'Imran Khan (Spouse)', '+91-9800000404', ARRAY['Aspirin'], ARRAY['Hypothyroidism'])
ON CONFLICT (id) DO NOTHING;

-- 6. Patient-Hospital Links & Doctor Assignments
INSERT INTO public.patient_hospital_links (patient_id, hospital_id, admission_reference, discharge_date, status) VALUES
  ('70000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'SHM-2026-1042', CURRENT_DATE - 5, 'DISCHARGED'),
  ('70000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 'SHM-2026-1088', CURRENT_DATE - 3, 'DISCHARGED'),
  ('70000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001', 'SHM-2026-1102', CURRENT_DATE - 2, 'DISCHARGED'),
  ('70000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000001', 'SHM-2026-1119', CURRENT_DATE - 1, 'DISCHARGED')
ON CONFLICT DO NOTHING;

INSERT INTO public.doctor_patient_assignments (doctor_id, patient_id, hospital_id, care_role, status, assigned_by) VALUES
  ('60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Primary Cardiologist', 'ACTIVE', '20000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001', 'Orthopedic Surgeon', 'ACTIVE', '20000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000003', '50000000-0000-4000-8000-000000000001', 'Recovery Physician', 'ACTIVE', '20000000-0000-4000-8000-000000000001'),
  ('60000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000004', '50000000-0000-4000-8000-000000000001', 'Internal Medicine Specialist', 'ACTIVE', '20000000-0000-4000-8000-000000000001')
ON CONFLICT DO NOTHING;
