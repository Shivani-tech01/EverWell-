import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  full_name: z.string().min(2).max(120),
  phone: z.string().max(24).optional().default(''),
  // Only hospital registration is permitted via public registration
  role: z.literal('HOSPITAL_ADMIN').optional().default('HOSPITAL_ADMIN'),
  preferred_language: z.enum(['en', 'hi']).optional().default('en'),
  hospital_name: z.string().min(2, 'Hospital name is required'),
  hospital_registration_number: z.string().min(2, 'Clinical registration number is required'),
  hfr_id: z.string().optional(),
  facility_type: z.string().optional(),
  address_line: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z.string().optional(),
});

export const activateAccountSchema = z.object({
  email: z.string().email(),
  activation_code: z.string().min(4, 'Activation code is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const adminLoginSchema = z.object({
  password: z.string().min(1, 'Admin password is required'),
});

export const hospitalDecisionSchema = z.object({
  decision: z.enum(['UNDER_REVIEW', 'NEEDS_MORE_INFORMATION', 'VERIFIED', 'REJECTED', 'SUSPENDED']),
  notes: z.string().min(4, 'Provide a clear audit reason for this verification decision'),
});

export const doctorInviteSchema = z.object({
  doctor_email: z.string().email(),
  doctor_name: z.string().min(2),
  department: z.string().min(2).default('General Medicine'),
  expires_in_days: z.number().int().min(1).max(30).optional().default(7),
});

export const patientInviteSchema = z.object({
  patient_name: z.string().min(2),
  patient_email: z.string().email().optional().or(z.literal('')),
  patient_phone: z.string().optional().default(''),
  doctor_id: z.string().min(1, 'Select an affiliated doctor'),
  admission_reference: z.string().min(2),
});

export const hospitalCreateDoctorSchema = z.object({
  full_name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().max(24).optional().default(''),
  medical_registration_number: z.string().min(2).max(80),
  specialization: z.string().min(2).max(120),
  qualifications: z.string().max(160).optional().default('MBBS, MD'),
  department: z.string().min(2).max(120).optional().default('General Medicine'),
  experience_years: z.coerce.number().int().min(0).max(80).optional().default(1),
});

export const hospitalCreatePatientSchema = z.object({
  patient_name: z.string().min(2).max(120),
  patient_email: z.string().email('Patient email is required for account activation'),
  patient_phone: z.string().max(24).optional().default(''),
  preferred_language: z.enum(['en', 'hi']).optional().default('en'),
  doctor_id: z.string().min(1, 'Select an affiliated doctor'),
  admission_reference: z.string().min(2).max(100),
  gender: z.string().max(32).optional().default(''),
  blood_group: z.string().max(12).optional().default(''),
  emergency_contact_name: z.string().max(120).optional().default(''),
  emergency_contact_phone: z.string().max(24).optional().default(''),
});

export const checkinSchema = z.object({
  mood_rating: z.number().int().min(1).max(5),
  pain_level: z.number().int().min(0).max(10),
  energy_level: z.number().int().min(1).max(5),
  symptom_notes: z.string().max(1000).optional().default(''),
});

export const measurementSchema = z.object({
  metric_type: z.enum(['BLOOD_PRESSURE', 'BLOOD_GLUCOSE', 'TEMPERATURE', 'SPO2', 'HEART_RATE', 'WEIGHT']),
  value_primary: z.number(),
  value_secondary: z.number().nullable().optional(),
  unit: z.string().min(1).max(20),
  notes: z.string().max(300).optional().default(''),
});

export const caregiverSchema = z.object({
  caregiver_name: z.string().min(2),
  caregiver_email: z.string().email(),
  caregiver_phone: z.string().max(24).optional().default(''),
  relationship: z.string().min(2),
});

export const aiChatSchema = z.object({
  question: z.string().min(2).max(1000),
  language: z.enum(['en', 'hi']).optional().default('en'),
});
