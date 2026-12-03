import fs from 'node:fs';
import { env } from '../config/env.js';
import { getIntegrationStatus } from '../config/supabase.js';
import { resetDemoStore } from '../services/store.js';
import {
  selectRows,
  selectOne,
  updateById,
  recordAuditLogEntry,
} from '../repositories/db.js';
import {
  findDoctorByProfileId,
  findPatientByProfileId,
  findHospitalByAdminUserId,
  getAuthorizedDoctorAssignments,
  findHospitalDocumentById,
  findMedicalDocumentById,
} from '../services/authLookup.js';
import { createAuthorizedSignedUrl, resolveLocalSignedToken } from '../services/storageService.js';
import { isDesignatedSuperadminEmail, isAuthorizedSuperadminUser } from '../middleware/auth.js';

export async function getHealth(req, res) {
  const integrations = await getIntegrationStatus();
  return res.json({
    status: 'ok',
    service: 'EVERWELL Recovery Coordination API',
    timestamp: new Date().toISOString(),
    integrations,
  });
}

export async function getNotifications(req, res, next) {
  try {
    const notifications = await selectRows('notifications', {
      filters: { user_id: req.user.id },
      orderBy: 'created_at',
      ascending: false,
      limit: 40,
    });
    return res.json({ notifications });
  } catch (err) {
    return next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    const { id } = req.params;
    const notif = await selectOne('notifications', { id, user_id: req.user.id });
    if (!notif) return res.status(404).json({ error: 'Notification not found.' });
    const updated = await updateById('notifications', id, { is_read: true });
    return res.json({ notification: updated || { ...notif, is_read: true } });
  } catch (err) {
    return next(err);
  }
}

export async function getSignedDocumentUrl(req, res, next) {
  try {
    const { docId } = req.params;
    const { type = 'medical' } = req.query;

    if (type === 'hospital') {
      const doc = await findHospitalDocumentById(docId);

      let allowed = false;
      if (doc) {
        if (req.user.role === 'SUPERADMIN') {
          allowed = isAuthorizedSuperadminUser(req.user);
        } else if (req.user.role === 'HOSPITAL_ADMIN') {
          const hospital = await findHospitalByAdminUserId(req.user.id);
          allowed = Boolean(hospital && hospital.id === doc.hospital_id);
        }
      }

      if (!doc || !allowed) {
        return res.status(403).json({ error: 'Access denied or hospital document unavailable.' });
      }

      if (!doc.storage_path) {
        await recordAuditLogEntry({
          actorUserId: req.user.id,
          actorRole: req.user.role,
          action: 'DOCUMENT_SIGNED_URL_ISSUED',
          entityType: 'hospital_document',
          entityId: doc.id,
          newValue: { delivery: 'inline_text', hospital_id: doc.hospital_id, file_name: doc.file_name },
          reason: 'Authorized user accessed hospital verification document text.',
        });
        return res.json({ inlineText: doc.ocr_text, fileName: doc.file_name });
      }

      const signed = await createAuthorizedSignedUrl({
        storagePath: doc.storage_path,
        bucketType: 'hospital',
        requestedByUserId: req.user.id,
        fileName: doc.file_name,
      });

      await recordAuditLogEntry({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'DOCUMENT_SIGNED_URL_ISSUED',
        entityType: 'hospital_document',
        entityId: doc.id,
        newValue: {
          bucket: 'hospital-documents',
          hospital_id: doc.hospital_id,
          file_name: doc.file_name,
          expiresInSeconds: signed?.expiresInSeconds,
        },
        reason: 'Issued short-lived signed URL for authorized hospital document access.',
      });

      return res.json({ ...signed, fileName: doc.file_name });
    }

    const doc = await findMedicalDocumentById(docId);

    let allowed = false;
    if (doc) {
      if (req.user.role === 'PATIENT') {
        const patient = await findPatientByProfileId(req.user.id);
        allowed = Boolean(
          patient &&
            doc.patient_id === patient.id &&
            doc.is_patient_visible === true &&
            doc.status === 'APPROVED'
        );
      } else if (req.user.role === 'DOCTOR') {
        const doctor = await findDoctorByProfileId(req.user.id);
        if (doctor) {
          const authorizedAssignments = await getAuthorizedDoctorAssignments(doctor.id, doc.patient_id);
          const authorizedHospitalIds = new Set(authorizedAssignments.map((a) => a.hospital_id));
          allowed = authorizedHospitalIds.has(doc.hospital_id);
        }
      }
    }

    if (!doc || !allowed) {
      return res.status(403).json({ error: 'Access denied or medical document unavailable.' });
    }

    if (!doc.storage_path) {
      await recordAuditLogEntry({
        actorUserId: req.user.id,
        actorRole: req.user.role,
        action: 'DOCUMENT_SIGNED_URL_ISSUED',
        entityType: 'medical_document',
        entityId: doc.id,
        newValue: { delivery: 'inline_text', patient_id: doc.patient_id, file_name: doc.file_name },
        reason: 'Authorized user accessed approved medical document preview.',
      });
      return res.json({ inlineText: doc.extracted_text, fileName: doc.file_name });
    }

    const signed = await createAuthorizedSignedUrl({
      storagePath: doc.storage_path,
      bucketType: 'medical',
      requestedByUserId: req.user.id,
      fileName: doc.file_name,
    });

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'DOCUMENT_SIGNED_URL_ISSUED',
      entityType: 'medical_document',
      entityId: doc.id,
      newValue: {
        bucket: 'medical-documents',
        patient_id: doc.patient_id,
        hospital_id: doc.hospital_id,
        file_name: doc.file_name,
        expiresInSeconds: signed?.expiresInSeconds,
      },
      reason: 'Issued short-lived signed URL for authorized medical document access.',
    });

    return res.json({ ...signed, fileName: doc.file_name });
  } catch (err) {
    return next(err);
  }
}

export async function serveSignedLocalFile(req, res) {
  if (!env.demoMode) {
    return res.status(404).json({ error: 'Local signed document route is disabled outside Demo Mode.' });
  }

  try {
    const { fullPath, fileName } = resolveLocalSignedToken(req.params.token);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'File no longer exists in private storage.' });
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    return res.sendFile(fullPath);
  } catch {
    return res.status(403).json({ error: 'Signed download link is invalid or expired.' });
  }
}

export async function resetDemoData(req, res) {
  if (!env.demoMode) {
    return res.status(403).json({ error: 'Demo reset is disabled in Live Mode.' });
  }
  if (env.nodeEnv === 'production') {
    return res.status(403).json({ error: 'Demo reset is disabled in production environments.' });
  }
  if (req.user?.role !== 'SUPERADMIN' || req.user.is_demo_admin || !isDesignatedSuperadminEmail(req.user.email)) {
    return res.status(403).json({
      error: 'Only the designated Superadmin may trigger a development demo reset.',
    });
  }
  if (req.body?.confirm !== true) {
    return res.status(400).json({
      error: 'Explicit confirmation ({ confirm: true }) is required to reset demo data.',
    });
  }
  resetDemoStore();
  return res.json({ message: 'Demo dataset reset to clean initial fictional seed state.' });
}
