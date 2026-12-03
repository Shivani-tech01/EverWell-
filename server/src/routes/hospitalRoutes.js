import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  authenticate,
  requireRole,
  requireHospitalOwnership,
  requireVerifiedHospital,
} from '../middleware/auth.js';
import { uploadSingleDocument, verifyUploadedFileContent } from '../middleware/errorHandler.js';
import {
  getHospitalDashboard,
  updateHospitalProfile,
  requestHospitalEmailVerificationOtp,
  verifyHospitalEmailVerificationOtp,
  verifyHospitalContactChannel,
  uploadHospitalDocument,
  createHospitalDoctor,
  createHospitalPatient,
  createDoctorInvitation,
  updateDoctorAffiliation,
  createPatientInvitation,
} from '../controllers/hospitalController.js';

const router = Router();

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification code requests. Please try again in 15 minutes.' },
});

router.use(authenticate, requireRole('HOSPITAL_ADMIN'), requireHospitalOwnership);

router.get('/dashboard', getHospitalDashboard);
router.patch('/profile', updateHospitalProfile);
router.post('/email-otp/request', otpLimiter, requestHospitalEmailVerificationOtp);
router.post('/email-otp/verify', otpLimiter, verifyHospitalEmailVerificationOtp);
router.post('/verify-contact', otpLimiter, verifyHospitalContactChannel);
router.post('/documents', uploadSingleDocument, verifyUploadedFileContent, uploadHospitalDocument);

// Strictly verified-hospital-only endpoints
router.post('/doctors', requireVerifiedHospital, createHospitalDoctor);
router.post('/patients', requireVerifiedHospital, createHospitalPatient);
router.post('/doctor-invitations', requireVerifiedHospital, createDoctorInvitation);
router.patch('/affiliations/:affiliationId', requireVerifiedHospital, updateDoctorAffiliation);
router.post('/patient-invitations', requireVerifiedHospital, createPatientInvitation);

export default router;
