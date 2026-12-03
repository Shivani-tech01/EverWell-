import { Router } from 'express';
import {
  authenticate,
  requireRole,
  requireAssignedDoctor,
} from '../middleware/auth.js';
import { uploadSingleDocument, verifyUploadedFileContent } from '../middleware/errorHandler.js';
import {
  getDoctorDashboard,
  acceptDoctorInvitation,
  getAssignedPatientDetail,
  uploadDischargeAndExtractDraft,
  updateRecoveryPlan,
  approveRecoveryPlan,
  createDoctorAppointment,
  updateDoctorAppointment,
} from '../controllers/doctorController.js';

const router = Router();

router.use(authenticate, requireRole('DOCTOR'));

router.get('/dashboard', getDoctorDashboard);
router.post('/invitations/accept', acceptDoctorInvitation);
router.get('/patients/:patientId', requireAssignedDoctor, getAssignedPatientDetail);
// Authorization runs BEFORE Multer buffers file bytes into memory, then magic bytes are validated
router.post(
  '/patients/:patientId/discharge-documents',
  requireAssignedDoctor,
  uploadSingleDocument,
  verifyUploadedFileContent,
  uploadDischargeAndExtractDraft
);
router.put('/recovery-plans/:planId', updateRecoveryPlan);
router.post('/recovery-plans/:planId/approve', approveRecoveryPlan);
router.post('/patients/:patientId/appointments', requireAssignedDoctor, createDoctorAppointment);
router.patch('/appointments/:appointmentId', updateDoctorAppointment);

export default router;
