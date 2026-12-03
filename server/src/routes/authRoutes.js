import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getDemoAccounts, register, activateAccount, login, adminLogin, getMe, updateMe } from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed authentication attempts. Please try again shortly.' },
});

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed Admin login attempts. Please try again in 15 minutes.' },
});

router.get('/demo-accounts', getDemoAccounts);
router.post('/admin-login', adminLoginLimiter, adminLogin);
router.post('/register', authLimiter, register);
router.post('/activate', authLimiter, activateAccount);
router.post('/login', authLimiter, login);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMe);

export default router;
