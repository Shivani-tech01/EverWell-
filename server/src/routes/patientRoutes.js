import { Router } from 'express';
import { authenticate, requireRole, requirePatientOwnership } from '../middleware/auth.js';
import {
  getPatientDashboard,
  acceptPatientInvitation,
  updateCareTaskStatus,
  handoverTaskToCaregiver,
  createCheckin,
  createHealthMeasurement,
  inviteCaregiver,
  removeCaregiver,
  askAiRecoveryAssistant,
} from '../controllers/patientController.js';

const router = Router();

router.use(authenticate, requireRole('PATIENT'), requirePatientOwnership);

router.get('/dashboard', getPatientDashboard);
router.post('/invitations/accept', acceptPatientInvitation);
router.patch('/tasks/:taskId', updateCareTaskStatus);
router.post('/tasks/:taskId/handover', handoverTaskToCaregiver);
router.post('/checkins', createCheckin);
router.post('/measurements', createHealthMeasurement);
router.post('/caregivers', inviteCaregiver);
router.delete('/caregivers/:caregiverId', removeCaregiver);
router.post('/ai-assistant', askAiRecoveryAssistant);

export default router;
