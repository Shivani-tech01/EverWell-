import bcrypt from 'bcryptjs';
import { chunkMedicalDocument } from '../../../ai-service/document_processing/chunker.js';

function isoDateOffset(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoDateTimeOffset(days, hours = 10, minutes = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function createInitialDemoData() {
  const demoPasswordHash = bcrypt.hashSync('EverwellDemo@2026', 10);
  const today = isoDateOffset(0);
  const yesterday = isoDateOffset(-1);

  const arjunDocText = `SAHAYADRI HEART & MULTISPECIALTY HOSPITAL — DISCHARGE SUMMARY
Patient: Arjun Verma (58/M) | Admission Ref: SHM-2026-1042 | Discharge Date: ${isoDateOffset(-5)}
Attending Physician: Dr. Ananya Rao, MD, DM (Cardiology)

DIAGNOSIS:
Single-vessel Coronary Artery Disease — Post Elective Percutaneous Transluminal Coronary Angioplasty (PTCA) with Drug-Eluting Stent to LAD. Essential Hypertension (controlled).

DISCHARGE MEDICATIONS:
1. Tab. Ecosprin 75 mg - Once daily after breakfast for 30 days (antiplatelet — do not stop without cardiologist advice).
2. Tab. Ticagrelor 90 mg - Twice daily (08:00 AM and 08:00 PM) after food for 30 days.
3. Tab. Atorvastatin 40 mg - Once daily at bedtime (09:30 PM) for 30 days.
4. Tab. Metoprolol Succinate 25 mg - Once daily after breakfast for 30 days (monitor pulse and BP).

DIETARY INSTRUCTIONS:
- Strict low-sodium diet (less than 2 grams of salt per day); avoid pickles, papad, packaged snacks, and processed foods.
- Heart-healthy home-cooked meals rich in vegetables, dals, oats, and whole grains; limit saturated oils and ghee.
- Maintain steady hydration of 1.8 to 2.0 litres of water daily unless advised otherwise.

ACTIVITY & MOBILITY GUIDELINES:
- Begin gentle indoor walking for 10 to 15 minutes twice a day on flat surfaces.
- Avoid lifting objects heavier than 5 kg, strenuous exertion, and driving for the first 14 days.
- Keep the right radial wrist puncture site clean and dry; avoid bending the wrist forcefully for 7 days.

WARNING SIGNS & ESCALATION:
- Seek immediate emergency care if you experience chest tightness, radiating arm or jaw pain, sudden shortness of breath, fainting, or persistent bleeding/swelling at the wrist puncture site.
- Call Sahayadri Cardiac Helpline (+91-20-55501010) or visit the nearest emergency department immediately. Never adjust blood thinner dosages on your own.

FOLLOW-UP SCHEDULE:
- Cardiology OPD follow-up with Dr. Ananya Rao on Day 7 post-discharge with Lipid Profile, Serum Creatinine, and Home BP Log.
- Cardiac rehabilitation assessment at 3 weeks.`;

  const sunitaDocText = `SAHAYADRI HEART & MULTISPECIALTY HOSPITAL — DISCHARGE SUMMARY
Patient: Sunita Sharma (66/F) | Admission Ref: SHM-2026-1088 | Discharge Date: ${isoDateOffset(-3)}
Attending Physician: Dr. Siddharth Menon, MS (Orthopedics)

DIAGNOSIS:
Severe Right Knee Osteoarthritis — Post Right Total Knee Replacement (TKR). Type 2 Diabetes Mellitus (controlled).

DISCHARGE MEDICATIONS:
1. Tab. Apixaban 2.5 mg - Twice daily (08:00 AM and 08:00 PM) after food for 14 days (DVT prevention).
2. Tab. Paracetamol 650 mg - Twice daily after food for 7 days for post-operative pain relief.
3. Cap. Calcium + Vitamin D3 500 mg - Once daily after lunch for 30 days.
4. Tab. Metformin 500 mg - Twice daily after breakfast and dinner (continue diabetes regimen).

DIETARY INSTRUCTIONS:
- High-protein vegetarian meals (paneer, dal, sprouts, curd) to support surgical tissue healing.
- Low-glycemic diabetic diet; avoid refined sugar, sweets, and sweetened beverages.
- Include fiber-rich vegetables and adequate water to prevent constipation while on recovery medicines.

ACTIVITY & MOBILITY GUIDELINES:
- Perform ankle pumps (20 repetitions every 2 hours while awake) and quad-setting exercises twice daily.
- Walk short distances indoors using a walker with caregiver supervision; avoid sitting cross-legged on the floor or using Indian-style squat toilets.
- Apply ice pack wrapped in a clean towel over the knee for 15 minutes after physiotherapy sessions.

WOUND & INCISION CARE:
- Keep waterproof surgical dressing dry and intact. Do not apply home oils, turmeric, or unprescribed ointments on the incision.
- Staples/sutures will be inspected and removed on Day 14 in Orthopedic OPD.

WARNING SIGNS & ESCALATION:
- Contact Dr. Siddharth Menon or visit emergency care immediately for fever above 100.4°F, pus or foul-smelling discharge from the knee wound, sudden calf swelling/tenderness, or severe chest pain/breathlessness.

FOLLOW-UP SCHEDULE:
- Orthopedic wound check and staple removal on Day 14 with Dr. Siddharth Menon.`;

  const rohanDocText = `SAHAYADRI HEART & MULTISPECIALTY HOSPITAL — DISCHARGE SUMMARY
Patient: Rohan Iyer (42/M) | Admission Ref: SHM-2026-1102 | Discharge Date: ${isoDateOffset(-2)}
Attending Physician: Dr. Ananya Rao

DIAGNOSIS:
Community-Acquired Right Lower Lobe Pneumonia with Acute Bronchial Asthma Exacerbation (resolved).

DISCHARGE MEDICATIONS:
1. Tab. Cefuroxime 500 mg - Twice daily after food for 5 days (complete full antibiotic course).
2. Budesonide + Formoterol Inhaler 200 mcg - 2 puffs twice daily (rinse mouth with water after every use).
3. Tab. Montelukast 10 mg - Once daily at bedtime for 14 days.

DIETARY INSTRUCTIONS:
- Warm fluids, soups, and light nutritious home-cooked meals; avoid ice-cold beverages and known dust/smoke triggers.

ACTIVITY & MOBILITY GUIDELINES:
- Rest for 5 days; practice incentive spirometry / deep breathing exercises 10 minutes twice daily.
- Avoid outdoor air pollution and vigorous exercise until follow-up clearance.

WARNING SIGNS & ESCALATION:
- Return to emergency care if SpO2 drops below 94%, fever returns above 100.4°F, or wheezing worsens despite inhaler use.

FOLLOW-UP SCHEDULE:
- Chest review and repeat CBC / SpO2 check after 7 days.`;

  const fatimaDocText = `SAHAYADRI HEART & MULTISPECIALTY HOSPITAL — DISCHARGE SUMMARY
Patient: Fatima Khan (49/F) | Admission Ref: SHM-2026-1119 | Discharge Date: ${isoDateOffset(-1)}
Attending Physician: Dr. Meera Nair, MD (Internal Medicine)

DIAGNOSIS:
Multinodular Goiter — Post Hemithyroidectomy with stable post-op calcium levels.

DISCHARGE MEDICATIONS:
1. Tab. Levothyroxine 50 mcg - Once daily on empty stomach at 06:30 AM (wait 45 minutes before tea or breakfast).
2. Tab. Calcium Carbonate 500 mg - Twice daily after meals for 14 days.

DIETARY INSTRUCTIONS:
- Soft warm foods for first 3 days, then normal balanced diet. Separate calcium supplements from Levothyroxine by at least 4 hours.

ACTIVITY & MOBILITY GUIDELINES:
- Avoid hyperextending the neck or lifting over 4 kg for 10 days. Keep neck dressing clean and dry.

WARNING SIGNS & ESCALATION:
- Seek immediate medical care for neck swelling, difficulty swallowing or breathing, hoarseness that worsens, or tingling/numbness around lips and fingertips.

FOLLOW-UP SCHEDULE:
- Endocrine & wound check in 7 days; repeat TSH & Serum Calcium at 4 weeks.`;

  const doc1Id = '80000000-0000-4000-8000-000000000001';
  const doc2Id = '80000000-0000-4000-8000-000000000002';
  const doc3Id = '80000000-0000-4000-8000-000000000003';
  const doc4Id = '80000000-0000-4000-8000-000000000004';

  const patient1Id = '70000000-0000-4000-8000-000000000001';
  const patient2Id = '70000000-0000-4000-8000-000000000002';
  const patient3Id = '70000000-0000-4000-8000-000000000003';
  const patient4Id = '70000000-0000-4000-8000-000000000004';

  const makeApprovedChunks = (text, documentId, patientId, documentTitle, isApproved = true) =>
    chunkMedicalDocument(text, { documentId, patientId }).map((c, idx) => ({
      id: `chunk-${documentId.slice(-4)}-${idx + 1}`,
      ...c,
      document_title: documentTitle,
      embedding_json: null,
      is_approved: isApproved,
      created_at: isoDateTimeOffset(-3),
    }));

  const document_chunks = [
    ...makeApprovedChunks(arjunDocText, doc1Id, patient1Id, 'Post-PTCA Cardiology Discharge Summary', true),
    ...makeApprovedChunks(sunitaDocText, doc2Id, patient2Id, 'Right Total Knee Replacement Discharge Summary', true),
    ...makeApprovedChunks(rohanDocText, doc3Id, patient3Id, 'Pneumonia & Asthma Recovery Discharge Summary', false),
    ...makeApprovedChunks(fatimaDocText, doc4Id, patient4Id, 'Post-Hemithyroidectomy Discharge Summary', true),
  ];

  const plan1Id = '90000000-0000-4000-8000-000000000001';
  const plan2Id = '90000000-0000-4000-8000-000000000002';
  const plan3Id = '90000000-0000-4000-8000-000000000003';
  const plan4Id = '90000000-0000-4000-8000-000000000004';

  const cg1Id = 'c0000000-0000-4000-8000-000000000001';
  const cg2Id = 'c0000000-0000-4000-8000-000000000002';
  const cg3Id = 'c0000000-0000-4000-8000-000000000003';

  return {
    profiles: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        email: 'superadmin@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Kavita Deshmukh',
        phone: '+91-9800000001',
        role: 'SUPERADMIN',
        preferred_language: 'en',
        avatar_initials: 'KD',
        is_active: true,
        created_at: isoDateTimeOffset(-45),
      },
      {
        id: '20000000-0000-4000-8000-000000000001',
        email: 'admin@sahayadri.demo',
        password_hash: demoPasswordHash,
        full_name: 'Rajeshwari Kulkarni',
        phone: '+91-9800000101',
        role: 'HOSPITAL_ADMIN',
        preferred_language: 'en',
        avatar_initials: 'RK',
        is_active: true,
        created_at: isoDateTimeOffset(-30),
      },
      {
        id: '20000000-0000-4000-8000-000000000002',
        email: 'admin@narmadacare.demo',
        password_hash: demoPasswordHash,
        full_name: 'Vikramaditya Joshi',
        phone: '+91-9800000102',
        role: 'HOSPITAL_ADMIN',
        preferred_language: 'en',
        avatar_initials: 'VJ',
        is_active: true,
        created_at: isoDateTimeOffset(-6),
      },
      {
        id: '30000000-0000-4000-8000-000000000001',
        email: 'dr.ananya@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Dr. Ananya Rao',
        phone: '+91-9800000201',
        role: 'DOCTOR',
        preferred_language: 'en',
        avatar_initials: 'AR',
        is_active: true,
        created_at: isoDateTimeOffset(-25),
      },
      {
        id: '30000000-0000-4000-8000-000000000002',
        email: 'dr.siddharth@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Dr. Siddharth Menon',
        phone: '+91-9800000202',
        role: 'DOCTOR',
        preferred_language: 'en',
        avatar_initials: 'SM',
        is_active: true,
        created_at: isoDateTimeOffset(-20),
      },
      {
        id: '30000000-0000-4000-8000-000000000003',
        email: 'dr.meera@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Dr. Meera Nair',
        phone: '+91-9800000203',
        role: 'DOCTOR',
        preferred_language: 'en',
        avatar_initials: 'MN',
        is_active: true,
        created_at: isoDateTimeOffset(-18),
      },
      {
        id: '40000000-0000-4000-8000-000000000001',
        email: 'arjun.verma@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Arjun Verma',
        phone: '+91-9800000301',
        role: 'PATIENT',
        preferred_language: 'en',
        avatar_initials: 'AV',
        is_active: true,
        created_at: isoDateTimeOffset(-15),
      },
      {
        id: '40000000-0000-4000-8000-000000000002',
        email: 'sunita.sharma@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Sunita Sharma',
        phone: '+91-9800000302',
        role: 'PATIENT',
        preferred_language: 'hi',
        avatar_initials: 'SS',
        is_active: true,
        created_at: isoDateTimeOffset(-12),
      },
      {
        id: '40000000-0000-4000-8000-000000000003',
        email: 'rohan.iyer@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Rohan Iyer',
        phone: '+91-9800000303',
        role: 'PATIENT',
        preferred_language: 'en',
        avatar_initials: 'RI',
        is_active: true,
        created_at: isoDateTimeOffset(-10),
      },
      {
        id: '40000000-0000-4000-8000-000000000004',
        email: 'fatima.khan@everwell.demo',
        password_hash: demoPasswordHash,
        full_name: 'Fatima Khan',
        phone: '+91-9800000304',
        role: 'PATIENT',
        preferred_language: 'en',
        avatar_initials: 'FK',
        is_active: true,
        created_at: isoDateTimeOffset(-9),
      },
    ],
    hospitals: [
      {
        id: '50000000-0000-4000-8000-000000000001',
        admin_user_id: '20000000-0000-4000-8000-000000000001',
        name: 'Sahayadri Heart & Multispecialty Hospital',
        registration_number: 'MH-REG-DEMO-2024-8841',
        hfr_id: 'IN-HFR-DEMO-00921',
        facility_type: 'Tertiary Cardiac & Multispecialty',
        contact_email: 'admin@sahayadri.demo',
        contact_phone: '+91-20-55501010',
        email_verified: true,
        phone_verified: true,
        address_line: '42 Baner Healthcare Corridor',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411045',
        verification_status: 'VERIFIED',
        verification_notes: 'Registration certificate, contact channels, and administrator identity manually verified by Everwell compliance team.',
        verified_by: '10000000-0000-4000-8000-000000000001',
        verified_at: isoDateTimeOffset(-14),
        created_at: isoDateTimeOffset(-20),
      },
      {
        id: '50000000-0000-4000-8000-000000000002',
        admin_user_id: '20000000-0000-4000-8000-000000000002',
        name: 'Narmada Care Orthopedic & General Hospital',
        registration_number: 'MP-REG-DEMO-2025-4419',
        hfr_id: 'IN-HFR-DEMO-01482',
        facility_type: 'Orthopedic & Surgical Care',
        contact_email: 'admin@narmadacare.demo',
        contact_phone: '+91-731-55502020',
        email_verified: true,
        phone_verified: true,
        address_line: '18 Vijay Nagar Medical Square',
        city: 'Indore',
        state: 'Madhya Pradesh',
        pincode: '452010',
        verification_status: 'UNDER_REVIEW',
        verification_notes: 'Registration certificate uploaded and OCR extracted. Awaiting Superadmin manual review and verification decision.',
        verified_by: null,
        verified_at: null,
        created_at: isoDateTimeOffset(-4),
      },
    ],
    hospital_documents: [
      {
        id: 'hd-0001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        uploaded_by: '20000000-0000-4000-8000-000000000001',
        document_type: 'REGISTRATION_CERTIFICATE',
        file_name: 'Sahayadri_Clinical_Establishment_Cert_DEMO.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        ocr_text:
          'FICTIONAL DEMO CERTIFICATE\nClinical Establishment Registration No: MH-REG-DEMO-2024-8841\nFacility: Sahayadri Heart & Multispecialty Hospital, Baner, Pune, Maharashtra\nHFR Reference: IN-HFR-DEMO-00921\nAuthorized Signatory: Rajeshwari Kulkarni',
        ocr_confidence: 96.4,
        ocr_note: 'OCR extracts text only and does not prove legal document authenticity.',
        created_at: isoDateTimeOffset(-19),
      },
      {
        id: 'hd-0002',
        hospital_id: '50000000-0000-4000-8000-000000000002',
        uploaded_by: '20000000-0000-4000-8000-000000000002',
        document_type: 'REGISTRATION_CERTIFICATE',
        file_name: 'NarmadaCare_State_Hospital_Registration_DEMO.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        ocr_text:
          'FICTIONAL DEMO CERTIFICATE\nState Clinical Registration No: MP-REG-DEMO-2025-4419\nFacility Name: Narmada Care Orthopedic & General Hospital, Vijay Nagar, Indore, MP\nHFR ID Listed: IN-HFR-DEMO-01482\nMedical Superintendent: Vikramaditya Joshi',
        ocr_confidence: 93.8,
        ocr_note: 'OCR extracts text only and does not prove legal document authenticity.',
        created_at: isoDateTimeOffset(-3),
      },
    ],
    hospital_verification_history: [
      {
        id: 'hvh-0001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        previous_status: 'PENDING',
        new_status: 'UNDER_REVIEW',
        reviewer_id: '10000000-0000-4000-8000-000000000001',
        decision_notes: 'Contact channel OTP verified and registration PDF received.',
        created_at: isoDateTimeOffset(-16),
      },
      {
        id: 'hvh-0002',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        previous_status: 'UNDER_REVIEW',
        new_status: 'VERIFIED',
        reviewer_id: '10000000-0000-4000-8000-000000000001',
        decision_notes: 'Manual verification completed. Hospital portal access activated.',
        created_at: isoDateTimeOffset(-14),
      },
      {
        id: 'hvh-0003',
        hospital_id: '50000000-0000-4000-8000-000000000002',
        previous_status: 'PENDING',
        new_status: 'UNDER_REVIEW',
        reviewer_id: '10000000-0000-4000-8000-000000000001',
        decision_notes: 'Moved to active review queue after document OCR extraction.',
        created_at: isoDateTimeOffset(-2),
      },
    ],
    doctors: [
      {
        id: '60000000-0000-4000-8000-000000000001',
        profile_id: '30000000-0000-4000-8000-000000000001',
        medical_registration_number: 'MMC-DEMO-48120',
        specialization: 'Cardiology & Post-Surgical Recovery',
        qualifications: 'MD, DM (Cardiology)',
        experience_years: 12,
        created_at: isoDateTimeOffset(-25),
      },
      {
        id: '60000000-0000-4000-8000-000000000002',
        profile_id: '30000000-0000-4000-8000-000000000002',
        medical_registration_number: 'KMC-DEMO-59211',
        specialization: 'Orthopedic Rehabilitation',
        qualifications: 'MS (Orthopedics)',
        experience_years: 9,
        created_at: isoDateTimeOffset(-20),
      },
      {
        id: '60000000-0000-4000-8000-000000000003',
        profile_id: '30000000-0000-4000-8000-000000000003',
        medical_registration_number: 'TMC-DEMO-61344',
        specialization: 'Internal Medicine & Endocrinology',
        qualifications: 'MD (Internal Medicine)',
        experience_years: 10,
        created_at: isoDateTimeOffset(-18),
      },
    ],
    doctor_hospital_affiliations: [
      {
        id: 'aff-0001',
        doctor_id: '60000000-0000-4000-8000-000000000001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        department: 'Cardiology',
        status: 'ACTIVE',
        approved_by: '20000000-0000-4000-8000-000000000001',
        approved_at: isoDateTimeOffset(-12),
        created_at: isoDateTimeOffset(-13),
      },
      {
        id: 'aff-0002',
        doctor_id: '60000000-0000-4000-8000-000000000002',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        department: 'Orthopedics',
        status: 'ACTIVE',
        approved_by: '20000000-0000-4000-8000-000000000001',
        approved_at: isoDateTimeOffset(-10),
        created_at: isoDateTimeOffset(-11),
      },
      {
        id: 'aff-0003',
        doctor_id: '60000000-0000-4000-8000-000000000003',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        department: 'Internal Medicine',
        status: 'ACTIVE',
        approved_by: '20000000-0000-4000-8000-000000000001',
        approved_at: isoDateTimeOffset(-8),
        created_at: isoDateTimeOffset(-9),
      },
    ],
    doctor_invitations: [
      {
        id: 'dinv-0001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        invited_by: '20000000-0000-4000-8000-000000000001',
        doctor_email: 'dr.meera@everwell.demo',
        doctor_name: 'Dr. Meera Nair',
        department: 'Endocrinology & Recovery',
        token: 'EVW-DOC-DEMO-7741',
        expires_at: isoDateTimeOffset(7),
        status: 'PENDING',
        accepted_by_doctor_id: null,
        created_at: isoDateTimeOffset(-1),
      },
    ],
    patients: [
      {
        id: patient1Id,
        profile_id: '40000000-0000-4000-8000-000000000001',
        date_of_birth: '1968-05-14',
        gender: 'Male',
        blood_group: 'B+',
        emergency_contact_name: 'Priya Verma (Daughter)',
        emergency_contact_phone: '+91-9800000401',
        allergies: ['Penicillin'],
        chronic_conditions: ['Hypertension', 'Coronary Artery Disease'],
        created_at: isoDateTimeOffset(-15),
      },
      {
        id: patient2Id,
        profile_id: '40000000-0000-4000-8000-000000000002',
        date_of_birth: '1959-11-22',
        gender: 'Female',
        blood_group: 'O+',
        emergency_contact_name: 'Amit Sharma (Son)',
        emergency_contact_phone: '+91-9800000402',
        allergies: ['Sulfa drugs'],
        chronic_conditions: ['Osteoarthritis', 'Type 2 Diabetes'],
        created_at: isoDateTimeOffset(-12),
      },
      {
        id: patient3Id,
        profile_id: '40000000-0000-4000-8000-000000000003',
        date_of_birth: '1984-03-09',
        gender: 'Male',
        blood_group: 'A+',
        emergency_contact_name: 'Sneha Iyer (Spouse)',
        emergency_contact_phone: '+91-9800000403',
        allergies: [],
        chronic_conditions: ['Bronchial Asthma'],
        created_at: isoDateTimeOffset(-10),
      },
      {
        id: patient4Id,
        profile_id: '40000000-0000-4000-8000-000000000004',
        date_of_birth: '1976-08-30',
        gender: 'Female',
        blood_group: 'AB+',
        emergency_contact_name: 'Imran Khan (Spouse)',
        emergency_contact_phone: '+91-9800000404',
        allergies: ['Aspirin'],
        chronic_conditions: ['Hypothyroidism'],
        created_at: isoDateTimeOffset(-9),
      },
    ],
    patient_invitations: [
      {
        id: 'pinv-0001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        doctor_id: '60000000-0000-4000-8000-000000000001',
        created_by: '20000000-0000-4000-8000-000000000001',
        patient_email: 'new.patient@everwell.demo',
        patient_phone: '+91-9800000399',
        patient_name: 'Demo Walk-In Discharge',
        admission_reference: 'SHM-2026-1199',
        invitation_code: 'EVW-PAT-2026',
        expires_at: isoDateTimeOffset(10),
        status: 'PENDING',
        accepted_by_patient_id: null,
        created_at: isoDateTimeOffset(-1),
      },
    ],
    patient_hospital_links: [
      {
        id: 'phl-0001',
        patient_id: patient1Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        admission_reference: 'SHM-2026-1042',
        discharge_date: isoDateOffset(-5),
        status: 'DISCHARGED',
        linked_at: isoDateTimeOffset(-6),
      },
      {
        id: 'phl-0002',
        patient_id: patient2Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        admission_reference: 'SHM-2026-1088',
        discharge_date: isoDateOffset(-3),
        status: 'DISCHARGED',
        linked_at: isoDateTimeOffset(-4),
      },
      {
        id: 'phl-0003',
        patient_id: patient3Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        admission_reference: 'SHM-2026-1102',
        discharge_date: isoDateOffset(-2),
        status: 'DISCHARGED',
        linked_at: isoDateTimeOffset(-3),
      },
      {
        id: 'phl-0004',
        patient_id: patient4Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        admission_reference: 'SHM-2026-1119',
        discharge_date: isoDateOffset(-1),
        status: 'DISCHARGED',
        linked_at: isoDateTimeOffset(-2),
      },
    ],
    doctor_patient_assignments: [
      {
        id: 'dpa-0001',
        doctor_id: '60000000-0000-4000-8000-000000000001',
        patient_id: patient1Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        care_role: 'Primary Cardiologist',
        status: 'ACTIVE',
        assigned_by: '20000000-0000-4000-8000-000000000001',
        assigned_at: isoDateTimeOffset(-6),
      },
      {
        id: 'dpa-0002',
        doctor_id: '60000000-0000-4000-8000-000000000002',
        patient_id: patient2Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        care_role: 'Orthopedic Surgeon',
        status: 'ACTIVE',
        assigned_by: '20000000-0000-4000-8000-000000000001',
        assigned_at: isoDateTimeOffset(-4),
      },
      {
        id: 'dpa-0003',
        doctor_id: '60000000-0000-4000-8000-000000000001',
        patient_id: patient3Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        care_role: 'Recovery Physician',
        status: 'ACTIVE',
        assigned_by: '20000000-0000-4000-8000-000000000001',
        assigned_at: isoDateTimeOffset(-3),
      },
      {
        id: 'dpa-0004',
        doctor_id: '60000000-0000-4000-8000-000000000003',
        patient_id: patient4Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        care_role: 'Internal Medicine Specialist',
        status: 'ACTIVE',
        assigned_by: '20000000-0000-4000-8000-000000000001',
        assigned_at: isoDateTimeOffset(-2),
      },
    ],
    medical_documents: [
      {
        id: doc1Id,
        patient_id: patient1Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        uploaded_by_doctor_id: '60000000-0000-4000-8000-000000000001',
        title: 'Post-PTCA Cardiology Discharge Summary',
        document_type: 'DISCHARGE_SUMMARY',
        file_name: 'ArjunVerma_PTCA_Discharge_Summary.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        extracted_text: arjunDocText,
        extraction_method: 'pdfjs',
        ai_provider: 'demo_heuristic',
        ocr_confidence: 98.2,
        status: 'APPROVED',
        is_patient_visible: true,
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: doc2Id,
        patient_id: patient2Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        uploaded_by_doctor_id: '60000000-0000-4000-8000-000000000002',
        title: 'Right Total Knee Replacement Discharge Summary',
        document_type: 'DISCHARGE_SUMMARY',
        file_name: 'SunitaSharma_TKR_Discharge_Summary.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        extracted_text: sunitaDocText,
        extraction_method: 'pdfjs',
        ai_provider: 'demo_heuristic',
        ocr_confidence: 97.5,
        status: 'APPROVED',
        is_patient_visible: true,
        created_at: isoDateTimeOffset(-3),
      },
      {
        id: doc3Id,
        patient_id: patient3Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        uploaded_by_doctor_id: '60000000-0000-4000-8000-000000000001',
        title: 'Pneumonia & Asthma Recovery Discharge Summary',
        document_type: 'DISCHARGE_SUMMARY',
        file_name: 'RohanIyer_Pneumonia_Discharge.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        extracted_text: rohanDocText,
        extraction_method: 'pdfjs',
        ai_provider: 'demo_heuristic',
        ocr_confidence: 95.0,
        status: 'EXTRACTED',
        is_patient_visible: false,
        created_at: isoDateTimeOffset(-1),
      },
      {
        id: doc4Id,
        patient_id: patient4Id,
        hospital_id: '50000000-0000-4000-8000-000000000001',
        uploaded_by_doctor_id: '60000000-0000-4000-8000-000000000003',
        title: 'Post-Hemithyroidectomy Discharge Summary',
        document_type: 'DISCHARGE_SUMMARY',
        file_name: 'FatimaKhan_Thyroid_Discharge.pdf',
        mime_type: 'text/plain',
        storage_path: null,
        extracted_text: fatimaDocText,
        extraction_method: 'pdfjs',
        ai_provider: 'demo_heuristic',
        ocr_confidence: 96.8,
        status: 'APPROVED',
        is_patient_visible: true,
        created_at: isoDateTimeOffset(-1),
      },
    ],
    document_chunks,
    recovery_plans: [
      {
        id: plan1Id,
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        source_document_id: doc1Id,
        title: '30-Day Post-Angioplasty Cardiac Recovery Plan',
        diagnosis_summary:
          'Post Elective PTCA with Drug-Eluting Stent (LAD) and controlled Hypertension. Focus on strict dual-antiplatelet adherence, low-sodium cardiac nutrition, and graded walking.',
        discharge_date: isoDateOffset(-5),
        recovery_duration_days: 30,
        dietary_instructions: [
          'Keep sodium intake below 2g/day — avoid pickles, papad, salted snacks, and packaged soups.',
          'Prefer home-cooked dal, green vegetables, oats, and whole grains with minimal oil.',
          'Drink 1.8–2.0 L of water evenly across the day unless advised otherwise.',
        ],
        activity_restrictions: [
          'Walk gently indoors for 10–15 minutes twice daily on flat surfaces.',
          'Do not lift more than 5 kg, drive, or climb multiple flights rapidly for the first 14 days.',
          'Keep the right radial wrist access site clean and dry; avoid forceful wrist bending for 7 days.',
        ],
        warning_signs: [
          'Chest pressure, tightness, or pain radiating to arm, neck, or jaw',
          'Sudden shortness of breath, cold sweats, or dizziness/fainting',
          'Expanding swelling, redness, numbness, or bleeding at the wrist puncture site',
        ],
        escalation_instructions:
          'Call Sahayadri Cardiac Helpline (+91-20-55501010) or go directly to the nearest Emergency Department if any warning sign occurs. Never stop Ecosprin or Ticagrelor without Dr. Ananya Rao’s approval.',
        timeline_milestones: [
          { day_range: 'Days 1–7', focus: 'Strict antiplatelet schedule, wrist care, daily BP logging & rest' },
          { day_range: 'Days 8–14', focus: 'First Cardiology OPD review, Lipid/Creatinine labs, 15-min walks' },
          { day_range: 'Days 15–30', focus: 'Supervised cardiac rehabilitation & gradual return to light work' },
        ],
        current_version: 1,
        status: 'ACTIVE',
        approved_by_doctor_id: '60000000-0000-4000-8000-000000000001',
        approved_at: isoDateTimeOffset(-5),
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: plan2Id,
        patient_id: patient2Id,
        doctor_id: '60000000-0000-4000-8000-000000000002',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        source_document_id: doc2Id,
        title: 'Right Total Knee Replacement Home Rehabilitation Plan',
        diagnosis_summary:
          'Post Right Total Knee Replacement with Type 2 Diabetes. Focus on DVT prevention, guided walker ambulation, sterile dressing care, and blood sugar monitoring.',
        discharge_date: isoDateOffset(-3),
        recovery_duration_days: 42,
        dietary_instructions: [
          'Include high-protein foods (paneer, dal, sprouts, curd) to accelerate wound healing.',
          'Maintain low-glycemic diabetic meals; avoid sweets and sugary drinks.',
          'Eat fiber-rich vegetables and hydrate well to prevent constipation.',
        ],
        activity_restrictions: [
          'Perform ankle pumps (20 reps every 2 hours) and quad sets twice daily.',
          'Walk indoors only with a walker and caregiver present; do not sit cross-legged or squat.',
          'Ice the knee for 15 minutes with a clean towel barrier after physiotherapy.',
        ],
        warning_signs: [
          'Fever above 100.4°F (38°C) or chills',
          'Pus, redness spreading around the incision, or dressing soaked with drainage',
          'Sudden calf swelling, warmth, or pain in either leg',
        ],
        escalation_instructions:
          'Contact Dr. Siddharth Menon’s Orthopedic Desk (+91-20-55501010) or visit emergency care immediately for wound infection or calf swelling.',
        timeline_milestones: [
          { day_range: 'Days 1–7', focus: 'DVT prevention, ankle pumps, walker mobility & ice therapy' },
          { day_range: 'Days 8–14', focus: 'Staple removal visit & progressive knee flexion exercises' },
          { day_range: 'Days 15–42', focus: 'Transition to cane & independent indoor walking' },
        ],
        current_version: 1,
        status: 'ACTIVE',
        approved_by_doctor_id: '60000000-0000-4000-8000-000000000002',
        approved_at: isoDateTimeOffset(-3),
        created_at: isoDateTimeOffset(-3),
      },
      {
        id: plan3Id,
        patient_id: patient3Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        source_document_id: doc3Id,
        title: 'Post-Pneumonia & Asthma Recovery Plan (AI Draft — Pending Doctor Approval)',
        diagnosis_summary:
          'Community-Acquired Right Lower Lobe Pneumonia with resolved Asthma exacerbation. Requires antibiotic completion, inhaler technique compliance, and SpO2 tracking.',
        discharge_date: isoDateOffset(-2),
        recovery_duration_days: 14,
        dietary_instructions: [
          'Warm fluids, soups, and balanced home-cooked meals; avoid ice-cold beverages.',
        ],
        activity_restrictions: [
          'Rest for 5 days and perform incentive spirometry 10 minutes twice daily.',
          'Avoid dust, smoke, and strenuous exercise until review.',
        ],
        warning_signs: [
          'SpO2 dropping below 94% on pulse oximeter',
          'Returning fever above 100.4°F or worsening wheezing',
        ],
        escalation_instructions:
          'Visit the emergency department if SpO2 falls below 94% or breathing becomes labored.',
        timeline_milestones: [
          { day_range: 'Days 1–5', focus: 'Complete Cefuroxime course and twice-daily spirometry' },
          { day_range: 'Days 6–14', focus: 'Day-7 chest review and gradual outdoor walking' },
        ],
        current_version: 1,
        status: 'DRAFT',
        approved_by_doctor_id: null,
        approved_at: null,
        created_at: isoDateTimeOffset(-1),
      },
      {
        id: plan4Id,
        patient_id: patient4Id,
        doctor_id: '60000000-0000-4000-8000-000000000003',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        source_document_id: doc4Id,
        title: 'Post-Hemithyroidectomy Endocrine Recovery Plan',
        diagnosis_summary:
          'Post Hemithyroidectomy for Multinodular Goiter. Maintain morning Levothyroxine timing and post-op calcium supplementation.',
        discharge_date: isoDateOffset(-1),
        recovery_duration_days: 28,
        dietary_instructions: [
          'Soft warm meals for 3 days; separate Calcium tablets from Levothyroxine by at least 4 hours.',
        ],
        activity_restrictions: [
          'Avoid neck hyperextension and lifting over 4 kg for 10 days.',
        ],
        warning_signs: [
          'Rapid neck swelling, trouble breathing or swallowing',
          'Tingling or numbness around lips or fingertips (low calcium sign)',
        ],
        escalation_instructions:
          'Report immediately to the emergency room for neck swelling, breathing difficulty, or facial/finger tingling.',
        timeline_milestones: [
          { day_range: 'Days 1–7', focus: 'Neck wound hygiene, morning hormone timing & calcium checks' },
          { day_range: 'Days 8–28', focus: 'Wound review and Week-4 TSH & Serum Calcium blood work' },
        ],
        current_version: 1,
        status: 'ACTIVE',
        approved_by_doctor_id: '60000000-0000-4000-8000-000000000003',
        approved_at: isoDateTimeOffset(-1),
        created_at: isoDateTimeOffset(-1),
      },
    ],
    recovery_plan_versions: [
      {
        id: 'rpv-0001',
        recovery_plan_id: plan1Id,
        version_number: 1,
        snapshot_json: { status: 'ACTIVE', title: '30-Day Post-Angioplasty Cardiac Recovery Plan' },
        change_reason: 'Initial doctor approval from PTCA discharge summary.',
        changed_by: '30000000-0000-4000-8000-000000000001',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'rpv-0002',
        recovery_plan_id: plan2Id,
        version_number: 1,
        snapshot_json: { status: 'ACTIVE', title: 'Right Total Knee Replacement Home Rehabilitation Plan' },
        change_reason: 'Initial orthopedic surgeon approval.',
        changed_by: '30000000-0000-4000-8000-000000000002',
        created_at: isoDateTimeOffset(-3),
      },
    ],
    prescriptions: [
      {
        id: 'rx-0001',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        medicine_name: 'Tab. Ecosprin',
        dosage: '75 mg',
        frequency: 'Once daily',
        timing_slots: ['08:30 AM'],
        food_relation: 'After breakfast',
        duration_days: 30,
        instructions: 'Antiplatelet therapy — never skip or discontinue without cardiologist review.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'rx-0002',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        medicine_name: 'Tab. Ticagrelor',
        dosage: '90 mg',
        frequency: 'Twice daily',
        timing_slots: ['08:30 AM', '08:30 PM'],
        food_relation: 'After food',
        duration_days: 30,
        instructions: 'Dual antiplatelet protection for coronary stent.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'rx-0003',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        medicine_name: 'Tab. Atorvastatin',
        dosage: '40 mg',
        frequency: 'Once daily at bedtime',
        timing_slots: ['09:30 PM'],
        food_relation: 'After dinner',
        duration_days: 30,
        instructions: 'Lipid lowering therapy.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'rx-0004',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        medicine_name: 'Tab. Metoprolol Succinate',
        dosage: '25 mg',
        frequency: 'Once daily',
        timing_slots: ['08:30 AM'],
        food_relation: 'After breakfast',
        duration_days: 30,
        instructions: 'Check morning pulse & blood pressure before taking.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'rx-0005',
        recovery_plan_id: plan2Id,
        patient_id: patient2Id,
        doctor_id: '60000000-0000-4000-8000-000000000002',
        medicine_name: 'Tab. Apixaban',
        dosage: '2.5 mg',
        frequency: 'Twice daily',
        timing_slots: ['08:00 AM', '08:00 PM'],
        food_relation: 'After food',
        duration_days: 14,
        instructions: 'Post-TKR blood clot prevention.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-3),
      },
      {
        id: 'rx-0006',
        recovery_plan_id: plan2Id,
        patient_id: patient2Id,
        doctor_id: '60000000-0000-4000-8000-000000000002',
        medicine_name: 'Tab. Paracetamol',
        dosage: '650 mg',
        frequency: 'Twice daily',
        timing_slots: ['09:00 AM', '09:00 PM'],
        food_relation: 'After food',
        duration_days: 7,
        instructions: 'Post-operative pain relief.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-3),
      },
      {
        id: 'rx-0007',
        recovery_plan_id: plan3Id,
        patient_id: patient3Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        medicine_name: 'Tab. Cefuroxime',
        dosage: '500 mg',
        frequency: 'Twice daily',
        timing_slots: ['08:30 AM', '08:30 PM'],
        food_relation: 'After food',
        duration_days: 5,
        instructions: 'Draft extracted from discharge summary — doctor verification required.',
        current_version: 1,
        status: 'DRAFT',
        created_at: isoDateTimeOffset(-1),
      },
      {
        id: 'rx-0008',
        recovery_plan_id: plan4Id,
        patient_id: patient4Id,
        doctor_id: '60000000-0000-4000-8000-000000000003',
        medicine_name: 'Tab. Levothyroxine',
        dosage: '50 mcg',
        frequency: 'Once daily',
        timing_slots: ['06:30 AM'],
        food_relation: 'On empty stomach',
        duration_days: 30,
        instructions: 'Wait 45 minutes before breakfast; separate from calcium by 4 hours.',
        current_version: 1,
        status: 'ACTIVE',
        created_at: isoDateTimeOffset(-1),
      },
    ],
    prescription_versions: [
      {
        id: 'rxv-0001',
        prescription_id: 'rx-0001',
        version_number: 1,
        snapshot_json: { medicine_name: 'Tab. Ecosprin', dosage: '75 mg', frequency: 'Once daily' },
        change_reason: 'Approved upon discharge.',
        changed_by: '30000000-0000-4000-8000-000000000001',
        created_at: isoDateTimeOffset(-5),
      },
    ],
    caregiver_groups: [
      {
        id: cg1Id,
        patient_id: patient1Id,
        caregiver_user_id: null,
        caregiver_name: 'Priya Verma',
        caregiver_email: 'priya.verma@family.demo',
        caregiver_phone: '+91-9800000401',
        relationship: 'Daughter (Primary Caregiver)',
        status: 'ACTIVE',
        invite_code: 'CG-ARJUN-01',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: cg2Id,
        patient_id: patient1Id,
        caregiver_user_id: null,
        caregiver_name: 'Rakesh Verma',
        caregiver_email: 'rakesh.verma@family.demo',
        caregiver_phone: '+91-9800000411',
        relationship: 'Brother (Evening Shift)',
        status: 'ACTIVE',
        invite_code: 'CG-ARJUN-02',
        created_at: isoDateTimeOffset(-4),
      },
      {
        id: cg3Id,
        patient_id: patient2Id,
        caregiver_user_id: null,
        caregiver_name: 'Amit Sharma',
        caregiver_email: 'amit.sharma@family.demo',
        caregiver_phone: '+91-9800000402',
        relationship: 'Son (Primary Caregiver)',
        status: 'ACTIVE',
        invite_code: 'CG-SUNITA-01',
        created_at: isoDateTimeOffset(-3),
      },
    ],
    care_tasks: [
      {
        id: 'task-0001',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: 'rx-0001',
        title: 'Morning Medicines: Ecosprin 75mg, Ticagrelor 90mg, Metoprolol 25mg',
        description: 'Take after breakfast with a full glass of water.',
        category: 'MEDICATION',
        scheduled_date: today,
        scheduled_time: '08:30 AM',
        status: 'COMPLETED',
        completed_at: isoDateTimeOffset(0, 8, 42),
        completed_by: '40000000-0000-4000-8000-000000000001',
        assigned_caregiver_id: cg1Id,
        handover_history: [],
        notes: 'Taken after oats breakfast.',
      },
      {
        id: 'task-0002',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: null,
        title: 'Morning Blood Pressure & Pulse Check',
        description: 'Rest 5 minutes seated before recording reading.',
        category: 'MONITORING',
        scheduled_date: today,
        scheduled_time: '09:15 AM',
        status: 'COMPLETED',
        completed_at: isoDateTimeOffset(0, 9, 20),
        completed_by: '40000000-0000-4000-8000-000000000001',
        assigned_caregiver_id: cg1Id,
        handover_history: [],
        notes: '124/78 mmHg, pulse 68 bpm.',
      },
      {
        id: 'task-0003',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: null,
        title: 'Gentle 12-Minute Indoor Walk',
        description: 'Flat corridor walk at comfortable pace; stop if breathless.',
        category: 'EXERCISE',
        scheduled_date: today,
        scheduled_time: '05:00 PM',
        status: 'PENDING',
        completed_at: null,
        completed_by: null,
        assigned_caregiver_id: cg2Id,
        handover_history: [
          {
            from_caregiver: 'Priya Verma',
            to_caregiver: 'Rakesh Verma',
            reason: 'Priya has evening office meeting; Rakesh supervising walk.',
            timestamp: isoDateTimeOffset(0, 11, 15),
          },
        ],
        notes: '',
      },
      {
        id: 'task-0004',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: 'rx-0002',
        title: 'Evening Ticagrelor 90 mg (After Dinner)',
        description: 'Take after low-sodium home-cooked dinner.',
        category: 'MEDICATION',
        scheduled_date: today,
        scheduled_time: '08:30 PM',
        status: 'PENDING',
        completed_at: null,
        completed_by: null,
        assigned_caregiver_id: cg2Id,
        handover_history: [],
        notes: '',
      },
      {
        id: 'task-0005',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: 'rx-0003',
        title: 'Bedtime Atorvastatin 40 mg',
        description: 'Take before sleep.',
        category: 'MEDICATION',
        scheduled_date: today,
        scheduled_time: '09:30 PM',
        status: 'PENDING',
        completed_at: null,
        completed_by: null,
        assigned_caregiver_id: cg1Id,
        handover_history: [],
        notes: '',
      },
      {
        id: 'task-0006',
        recovery_plan_id: plan1Id,
        patient_id: patient1Id,
        prescription_id: 'rx-0002',
        title: 'Yesterday Evening Ticagrelor 90 mg',
        description: 'Completed on schedule.',
        category: 'MEDICATION',
        scheduled_date: yesterday,
        scheduled_time: '08:30 PM',
        status: 'COMPLETED',
        completed_at: isoDateTimeOffset(-1, 20, 35),
        completed_by: '40000000-0000-4000-8000-000000000001',
        assigned_caregiver_id: cg1Id,
        handover_history: [],
        notes: '',
      },
      // Sunita Sharma tasks
      {
        id: 'task-0007',
        recovery_plan_id: plan2Id,
        patient_id: patient2Id,
        prescription_id: 'rx-0005',
        title: 'Morning Apixaban 2.5 mg + Paracetamol 650 mg',
        description: 'After high-protein diabetic breakfast.',
        category: 'MEDICATION',
        scheduled_date: today,
        scheduled_time: '08:00 AM',
        status: 'COMPLETED',
        completed_at: isoDateTimeOffset(0, 8, 15),
        completed_by: '40000000-0000-4000-8000-000000000002',
        assigned_caregiver_id: cg3Id,
        handover_history: [],
        notes: '',
      },
      {
        id: 'task-0008',
        recovery_plan_id: plan2Id,
        patient_id: patient2Id,
        prescription_id: null,
        title: 'Ankle Pumps & Guided Walker Mobility + 15 Min Ice Pack',
        description: '20 ankle pumps followed by 5-minute corridor walk with walker.',
        category: 'EXERCISE',
        scheduled_date: today,
        scheduled_time: '04:00 PM',
        status: 'PENDING',
        completed_at: null,
        completed_by: null,
        assigned_caregiver_id: cg3Id,
        handover_history: [],
        notes: '',
      },
    ],
    appointments: [
      {
        id: 'apt-0001',
        patient_id: patient1Id,
        doctor_id: '60000000-0000-4000-8000-000000000001',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        recovery_plan_id: plan1Id,
        title: 'Day-7 Cardiology Post-PTCA Review',
        appointment_type: 'In-Person Follow-up',
        scheduled_at: isoDateTimeOffset(2, 11, 0),
        location_or_link: 'Sahayadri Hospital, Cardiology OPD Wing B, Room 204',
        preparation_notes: 'Bring Fasting Lipid Profile, Serum Creatinine report, and 7-day Home BP Log.',
        status: 'SCHEDULED',
        created_at: isoDateTimeOffset(-5),
      },
      {
        id: 'apt-0002',
        patient_id: patient2Id,
        doctor_id: '60000000-0000-4000-8000-000000000002',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        recovery_plan_id: plan2Id,
        title: 'Day-14 Knee Wound Inspection & Staple Removal',
        appointment_type: 'In-Person Follow-up',
        scheduled_at: isoDateTimeOffset(11, 10, 30),
        location_or_link: 'Sahayadri Hospital, Orthopedic Rehab Suite 102',
        preparation_notes: 'Wear loose trousers; bring blood sugar log.',
        status: 'SCHEDULED',
        created_at: isoDateTimeOffset(-3),
      },
      {
        id: 'apt-0003',
        patient_id: patient4Id,
        doctor_id: '60000000-0000-4000-8000-000000000003',
        hospital_id: '50000000-0000-4000-8000-000000000001',
        recovery_plan_id: plan4Id,
        title: 'Post-Thyroidectomy Wound & Calcium Review',
        appointment_type: 'Tele-Consult Follow-up',
        scheduled_at: isoDateTimeOffset(6, 15, 0),
        location_or_link: 'Everwell Scheduled Tele-Consult Room (link shared by clinic)',
        preparation_notes: 'Share morning neck photo in well-lit room and serum calcium report.',
        status: 'SCHEDULED',
        created_at: isoDateTimeOffset(-1),
      },
    ],
    patient_checkins: [
      {
        id: 'chk-0001',
        patient_id: patient1Id,
        recovery_plan_id: plan1Id,
        checkin_date: isoDateOffset(-2),
        mood_rating: 4,
        pain_level: 2,
        energy_level: 3,
        symptom_notes: 'Mild wrist soreness at radial site; slept 7 hours well.',
        created_at: isoDateTimeOffset(-2, 10, 0),
      },
      {
        id: 'chk-0002',
        patient_id: patient1Id,
        recovery_plan_id: plan1Id,
        checkin_date: isoDateOffset(-1),
        mood_rating: 4,
        pain_level: 1,
        energy_level: 4,
        symptom_notes: 'Walked 10 minutes comfortably indoors. No chest discomfort.',
        created_at: isoDateTimeOffset(-1, 10, 0),
      },
      {
        id: 'chk-0003',
        patient_id: patient1Id,
        recovery_plan_id: plan1Id,
        checkin_date: today,
        mood_rating: 5,
        pain_level: 1,
        energy_level: 4,
        symptom_notes: 'Feeling steady and energetic after breakfast.',
        created_at: isoDateTimeOffset(0, 9, 30),
      },
      {
        id: 'chk-0004',
        patient_id: patient2Id,
        recovery_plan_id: plan2Id,
        checkin_date: today,
        mood_rating: 4,
        pain_level: 3,
        energy_level: 3,
        symptom_notes: 'Ice pack helped knee stiffness after morning walker session.',
        created_at: isoDateTimeOffset(0, 10, 15),
      },
    ],
    health_measurements: [
      {
        id: 'hm-0001',
        patient_id: patient1Id,
        metric_type: 'BLOOD_PRESSURE',
        value_primary: 134,
        value_secondary: 84,
        unit: 'mmHg',
        recorded_at: isoDateTimeOffset(-4, 9, 0),
        recorded_by: '40000000-0000-4000-8000-000000000001',
        notes: 'Day 1 at home',
      },
      {
        id: 'hm-0002',
        patient_id: patient1Id,
        metric_type: 'BLOOD_PRESSURE',
        value_primary: 129,
        value_secondary: 82,
        unit: 'mmHg',
        recorded_at: isoDateTimeOffset(-3, 9, 0),
        recorded_by: '40000000-0000-4000-8000-000000000001',
        notes: 'Morning seated',
      },
      {
        id: 'hm-0003',
        patient_id: patient1Id,
        metric_type: 'BLOOD_PRESSURE',
        value_primary: 126,
        value_secondary: 80,
        unit: 'mmHg',
        recorded_at: isoDateTimeOffset(-2, 9, 0),
        recorded_by: '40000000-0000-4000-8000-000000000001',
        notes: 'Consistent',
      },
      {
        id: 'hm-0004',
        patient_id: patient1Id,
        metric_type: 'BLOOD_PRESSURE',
        value_primary: 124,
        value_secondary: 78,
        unit: 'mmHg',
        recorded_at: isoDateTimeOffset(0, 9, 20),
        recorded_by: '40000000-0000-4000-8000-000000000001',
        notes: 'Target range',
      },
      {
        id: 'hm-0005',
        patient_id: patient1Id,
        metric_type: 'HEART_RATE',
        value_primary: 68,
        value_secondary: null,
        unit: 'bpm',
        recorded_at: isoDateTimeOffset(0, 9, 20),
        recorded_by: '40000000-0000-4000-8000-000000000001',
        notes: 'Resting pulse',
      },
      {
        id: 'hm-0006',
        patient_id: patient2Id,
        metric_type: 'BLOOD_GLUCOSE',
        value_primary: 128,
        value_secondary: null,
        unit: 'mg/dL',
        recorded_at: isoDateTimeOffset(0, 7, 30),
        recorded_by: '40000000-0000-4000-8000-000000000002',
        notes: 'Fasting morning sugar',
      },
    ],
    notifications: [
      {
        id: 'notif-0001',
        user_id: '40000000-0000-4000-8000-000000000001',
        category: 'MEDICATION',
        title: 'Evening Ticagrelor 90 mg due at 08:30 PM',
        message: 'Remember to take Ticagrelor 90 mg after dinner as approved by Dr. Ananya Rao.',
        related_entity_type: 'care_task',
        related_entity_id: 'task-0004',
        is_read: false,
        created_at: isoDateTimeOffset(0, 12, 0),
      },
      {
        id: 'notif-0002',
        user_id: '40000000-0000-4000-8000-000000000001',
        category: 'APPOINTMENT',
        title: 'Upcoming Day-7 Cardiology Follow-up',
        message: 'Bring your Fasting Lipid Profile, Serum Creatinine report, and Home BP Log.',
        related_entity_type: 'appointment',
        related_entity_id: 'apt-0001',
        is_read: false,
        created_at: isoDateTimeOffset(0, 10, 0),
      },
      {
        id: 'notif-0003',
        user_id: '30000000-0000-4000-8000-000000000001',
        category: 'APPROVAL',
        title: 'Draft Recovery Plan Awaiting Review — Rohan Iyer',
        message: 'AI extracted discharge instructions for Rohan Iyer. Review and approve before patient access.',
        related_entity_type: 'recovery_plan',
        related_entity_id: plan3Id,
        is_read: false,
        created_at: isoDateTimeOffset(-1, 16, 0),
      },
      {
        id: 'notif-0004',
        user_id: '10000000-0000-4000-8000-000000000001',
        category: 'VERIFICATION',
        title: 'Hospital Verification Application Ready for Review',
        message: 'Narmada Care Orthopedic & General Hospital submitted registration documents (OCR extracted).',
        related_entity_type: 'hospital',
        related_entity_id: '50000000-0000-4000-8000-000000000002',
        is_read: false,
        created_at: isoDateTimeOffset(-2, 14, 0),
      },
    ],
    audit_logs: [
      {
        id: 'aud-0001',
        actor_user_id: '10000000-0000-4000-8000-000000000001',
        actor_role: 'SUPERADMIN',
        action: 'HOSPITAL_VERIFICATION_DECISION',
        entity_type: 'hospital',
        entity_id: '50000000-0000-4000-8000-000000000001',
        previous_value: { verification_status: 'UNDER_REVIEW' },
        new_value: { verification_status: 'VERIFIED' },
        reason: 'Manual verification of registration certificate and hospital contact channels completed.',
        created_at: isoDateTimeOffset(-14),
      },
      {
        id: 'aud-0002',
        actor_user_id: '30000000-0000-4000-8000-000000000001',
        actor_role: 'DOCTOR',
        action: 'RECOVERY_PLAN_APPROVED',
        entity_type: 'recovery_plan',
        entity_id: plan1Id,
        previous_value: { status: 'DRAFT', version: 1 },
        new_value: { status: 'ACTIVE', version: 1 },
        reason: 'Verified PTCA medications, sodium limit, and cardiac red flags prior to patient activation.',
        created_at: isoDateTimeOffset(-5),
      },
    ],
    hospital_email_otps: [],
  };
}
