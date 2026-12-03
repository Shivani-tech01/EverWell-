import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { supabaseAdmin } from '../config/supabase.js';
import {
  findProfileById,
  findHospitalByAdminUserId,
  findDoctorByProfileId,
  findPatientByProfileId,
  getAuthorizedDoctorAssignments,
} from '../services/authLookup.js';

export function isDesignatedSuperadminEmail(email = '') {
  return String(email || '').toLowerCase().trim() === env.designatedSuperadminEmail;
}

export function isSuperadminEnforcementActive() {
  return true;
}

export function signSessionToken(profile) {
  return jwt.sign(
    {
      sub: profile.id,
      email: profile.email,
      // Role is never trusted from client tokens; server re-derives role from authoritative DB/store records.
    },
    env.jwtSecret,
    { expiresIn: '12h' }
  );
}

export function signDemoAdminToken() {
  return jwt.sign(
    {
      sub: 'demo-admin',
      sessionType: 'DEMO_ADMIN',
      role: 'SUPERADMIN',
      is_demo_admin: true,
    },
    env.jwtSecret,
    { expiresIn: '2h' }
  );
}

export function signSuperadminPasswordToken(profile) {
  return jwt.sign(
    {
      sub: profile.id,
      email: profile.email,
      sessionType: 'SUPERADMIN_PASSWORD',
    },
    env.jwtSecret,
    { expiresIn: '2h' }
  );
}

export function isAuthorizedSuperadminUser(user) {
  if (!user || user.role !== 'SUPERADMIN') return false;
  if (!isSuperadminEnforcementActive()) return true;
  if (user.is_demo_admin && env.demoMode) return true;
  return isDesignatedSuperadminEmail(user.email);
}

/**
 * Server-side authentication middleware.
 * - Live Mode (DEMO_MODE=false): verifies token via Supabase Auth AND loads profile from Supabase PostgreSQL.
 * - Demo Mode (DEMO_MODE=true): verifies server JWT and loads profile from local persisted demo store.
 */
export async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    let userId = null;

    if (!env.demoMode && supabaseAdmin) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (!error && data?.user) {
        userId = data.user.id;
      } else if (env.superadminPassword) {
        const decoded = jwt.verify(token, env.jwtSecret);
        if (decoded?.sessionType !== 'SUPERADMIN_PASSWORD' || !decoded?.sub) {
          return res.status(401).json({ error: 'Invalid or expired Supabase session token.' });
        }
        userId = decoded.sub;
      } else {
        return res.status(401).json({ error: 'Invalid or expired Supabase session token.' });
      }
    } else {
      const decoded = jwt.verify(token, env.jwtSecret);
      if (decoded?.sessionType === 'DEMO_ADMIN') {
        if (!env.demoMode) {
          return res.status(403).json({
            error: 'Demo Admin sessions are disabled outside Demo Mode.',
          });
        }
        req.user = {
          id: 'demo-admin',
          email: '',
          full_name: 'Admin',
          phone: '',
          role: 'SUPERADMIN',
          preferred_language: 'en',
          avatar_initials: 'AD',
          is_demo_admin: true,
        };
        return next();
      }
      userId = decoded.sub;
    }

    const profile = await findProfileById(userId);
    if (!profile || !profile.is_active) {
      return res.status(401).json({ error: 'Account not found or inactive.' });
    }

    req.user = {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      phone: profile.phone,
      role: profile.role, // Authoritative server-side role
      preferred_language: profile.preferred_language,
      avatar_initials: profile.avatar_initials,
    };

    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid token.' });
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    if (req.user.role === 'SUPERADMIN' && !isAuthorizedSuperadminUser(req.user)) {
      return res.status(403).json({
        error: 'Access denied. Superadmin portal is restricted exclusively to the designated platform owner.',
      });
    }
    return next();
  };
}

export async function requireHospitalOwnership(req, res, next) {
  try {
    if (!req.user || req.user.role !== 'HOSPITAL_ADMIN') {
      return res.status(403).json({ error: 'Hospital administrator access required.' });
    }
    const hospital = await findHospitalByAdminUserId(req.user.id);
    if (!hospital) {
      return res.status(404).json({ error: 'Hospital profile not found.' });
    }
    if (req.params.hospitalId && req.params.hospitalId !== hospital.id) {
      return res.status(403).json({ error: 'Access denied. You may only access your own hospital.' });
    }
    req.hospital = hospital;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function requirePatientOwnership(req, res, next) {
  try {
    if (!req.user || req.user.role !== 'PATIENT') {
      return res.status(403).json({ error: 'Patient role required.' });
    }
    const patient = await findPatientByProfileId(req.user.id);
    if (!patient) {
      return res.status(404).json({ error: 'Patient profile not found.' });
    }
    if (req.params.patientId && req.params.patientId !== patient.id) {
      return res.status(403).json({ error: 'Access denied. You may only access your own patient records.' });
    }
    req.patient = patient;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function requireVerifiedHospital(req, res, next) {
  try {
    if (!req.user || req.user.role !== 'HOSPITAL_ADMIN') {
      return res.status(403).json({ error: 'Hospital administrator access required.' });
    }
    const hospital = req.hospital || (await findHospitalByAdminUserId(req.user.id));
    if (!hospital) {
      return res.status(404).json({ error: 'Hospital profile not found.' });
    }
    if (hospital.verification_status !== 'VERIFIED') {
      return res.status(403).json({
        error: `Privileged hospital actions require VERIFIED status. Current status: ${hospital.verification_status}.`,
        verification_status: hospital.verification_status,
      });
    }
    req.hospital = hospital;
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Pre-upload & route-level doctor authorization middleware.
 * Runs BEFORE Multer buffers file bytes into memory.
 * Verifies:
 *  - Authenticated DOCTOR profile exists
 *  - Active doctor-patient assignment exists for :patientId
 *  - Doctor holds an ACTIVE affiliation at the assignment hospital
 *  - Assignment hospital is currently VERIFIED (not SUSPENDED/REJECTED)
 */
export async function requireAuthorizedDoctorForPatient(req, res, next) {
  try {
    const { patientId } = req.params;
    if (!req.user || req.user.role !== 'DOCTOR') {
      return res.status(403).json({ error: 'Doctor role required.' });
    }

    const doctor = await findDoctorByProfileId(req.user.id);
    if (!doctor) {
      return res.status(403).json({ error: 'Doctor profile not found.' });
    }

    const authorizedAssignments = await getAuthorizedDoctorAssignments(doctor.id, patientId);
    if (authorizedAssignments.length === 0) {
      return res.status(403).json({
        error:
          'Access denied. You require an active patient assignment through an active affiliation at a verified hospital.',
      });
    }

    req.doctor = doctor;
    req.authorizedAssignments = authorizedAssignments;
    req.authorizedHospitalIds = new Set(authorizedAssignments.map((a) => a.hospital_id));
    return next();
  } catch (err) {
    return next(err);
  }
}

export const requireAssignedDoctor = requireAuthorizedDoctorForPatient;
