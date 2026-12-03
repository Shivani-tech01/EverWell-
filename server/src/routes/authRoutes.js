import { Router } from 'express';
import { getDemoAccounts, register, activateAccount, login, adminLogin, getMe, updateMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/demo-accounts', getDemoAccounts);
router.post('/admin-login', adminLogin);
router.post('/register', register);
router.post('/activate', activateAccount);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);

export default router;
