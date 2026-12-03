import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getSuperadminOverview,
  reviewHospitalDecision,
  runHospitalDocumentOcr,
  getAuditLogs,
} from '../controllers/superadminController.js';

const router = Router();

router.use(authenticate, requireRole('SUPERADMIN'));

router.get('/overview', getSuperadminOverview);
router.post('/hospitals/:hospitalId/decision', reviewHospitalDecision);
router.post('/hospitals/:hospitalId/ocr/:docId', runHospitalDocumentOcr);
router.get('/audit-logs', getAuditLogs);

export default router;
