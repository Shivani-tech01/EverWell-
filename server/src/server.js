import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { getStore } from './services/store.js';
import { errorHandler } from './middleware/errorHandler.js';
import commonRoutes from './routes/commonRoutes.js';
import authRoutes from './routes/authRoutes.js';
import superadminRoutes from './routes/superadminRoutes.js';
import hospitalRoutes from './routes/hospitalRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import patientRoutes from './routes/patientRoutes.js';

const app = express();

// Initialize persisted local demo store only when running in Demo Mode
if (env.demoMode) {
  getStore();
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: env.clientOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));

const apiLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this client. Please try again shortly.' },
});
app.use('/api', apiLimiter);

// Modular REST APIs
app.use('/api', commonRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/hospital', hospitalRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/patient', patientRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler);

if (process.env.EVERWELL_SKIP_LISTEN !== 'true') {
  app.listen(env.port, () => {
    console.log(
      `[EVERWELL API] Running on http://localhost:${env.port} (${env.demoMode ? 'DEMO_MODE' : 'LIVE_SUPABASE'})`
    );
  });
}

export default app;
