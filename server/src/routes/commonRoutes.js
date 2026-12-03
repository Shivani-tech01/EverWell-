import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  getHealth,
  getNotifications,
  markNotificationRead,
  getSignedDocumentUrl,
  serveSignedLocalFile,
  resetDemoData,
} from '../controllers/commonController.js';

const router = Router();

router.get('/health', getHealth);
router.post('/demo/reset', authenticate, requireRole('SUPERADMIN'), resetDemoData);
router.get('/documents/signed/:token', serveSignedLocalFile);

router.get('/notifications', authenticate, getNotifications);
router.patch('/notifications/:id/read', authenticate, markNotificationRead);
router.get('/documents/:docId/signed-url', authenticate, getSignedDocumentUrl);

export default router;
