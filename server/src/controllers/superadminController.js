import { v4 as uuidv4 } from 'uuid';
import {
  selectRows,
  selectOne,
  countRows,
  insertRow,
  updateById,
  recordAuditLogEntry,
  createNotificationRecord,
} from '../repositories/db.js';
import { findHospitalDocumentById } from '../services/authLookup.js';
import { downloadPrivateFileBuffer } from '../services/storageService.js';
import { hospitalDecisionSchema } from '../validators/schemas.js';
import { extractDocumentText } from '../../../ai-service/document_processing/ocrExtractor.js';

export async function getSuperadminOverview(req, res, next) {
  try {
    const [
      rawHospitals,
      allProfiles,
      allDocs,
      allHistory,
      allAffiliations,
      allDoctors,
      activeAssignments,
      totalPatients,
    ] = await Promise.all([
      selectRows('hospitals', { orderBy: 'created_at', ascending: false }),
      selectRows('profiles'),
      selectRows('hospital_documents', { orderBy: 'created_at', ascending: false }),
      selectRows('hospital_verification_history', { orderBy: 'created_at', ascending: false }),
      selectRows('doctor_hospital_affiliations', { orderBy: 'created_at', ascending: false }),
      selectRows('doctors', { orderBy: 'created_at', ascending: false }),
      selectRows('doctor_patient_assignments', { filters: { status: 'ACTIVE' } }),
      countRows('patients'),
    ]);

    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
    const hospitalMap = new Map(rawHospitals.map((h) => [h.id, h]));
    const activeAffiliations = allAffiliations.filter((a) => a.status === 'ACTIVE');

    const hospitals = rawHospitals.map((h) => {
      const admin = profileMap.get(h.admin_user_id);
      const documents = allDocs.filter((d) => d.hospital_id === h.id);
      const history = allHistory
        .filter((item) => item.hospital_id === h.id)
        .map((item) => ({
          ...item,
          reviewer_name:
            profileMap.get(item.reviewer_id)?.full_name || (item.reviewer_id === 'demo-admin' ? 'Admin' : 'System'),
        }));
      const affiliatedDoctorsCount = activeAffiliations.filter((a) => a.hospital_id === h.id).length;

      return {
        ...h,
        admin_name: admin?.full_name || 'Unknown',
        admin_email: admin?.email || h.contact_email,
        documents,
        verification_history: history,
        affiliated_doctors_count: affiliatedDoctorsCount,
      };
    });

    const doctors = allDoctors.map((doc) => {
      const profile = profileMap.get(doc.profile_id);
      const affiliations = allAffiliations
        .filter((a) => a.doctor_id === doc.id)
        .map((a) => ({
          id: a.id,
          hospital_id: a.hospital_id,
          hospital_name: hospitalMap.get(a.hospital_id)?.name || 'Hospital',
          hospital_status: hospitalMap.get(a.hospital_id)?.verification_status || 'PENDING',
          department: a.department,
          status: a.status,
          approved_at: a.approved_at,
        }));
      const activePatientsCount = activeAssignments.filter((a) => a.doctor_id === doc.id).length;

      return {
        id: doc.id,
        profile_id: doc.profile_id,
        full_name: profile?.full_name || 'Doctor',
        email: profile?.email || '',
        phone: profile?.phone || '',
        medical_registration_number: doc.medical_registration_number,
        specialization: doc.specialization,
        qualifications: doc.qualifications,
        experience_years: doc.experience_years ?? 0,
        affiliations,
        active_patients_count: activePatientsCount,
        created_at: doc.created_at,
      };
    });

    const totalDoctors = doctors.length;

    const stats = {
      totalHospitals: hospitals.length,
      verified: hospitals.filter((h) => h.verification_status === 'VERIFIED').length,
      pending: hospitals.filter((h) => h.verification_status === 'PENDING').length,
      underReview: hospitals.filter((h) => h.verification_status === 'UNDER_REVIEW').length,
      needsMoreInfo: hospitals.filter((h) => h.verification_status === 'NEEDS_MORE_INFORMATION').length,
      rejected: hospitals.filter((h) => h.verification_status === 'REJECTED').length,
      suspended: hospitals.filter((h) => h.verification_status === 'SUSPENDED').length,
      totalDoctors,
      totalPatients,
    };

    return res.json({
      stats,
      hospitals,
      doctors,
      complianceNotice:
        'OTP confirms contact channel control only, and OCR extracts machine-readable text only. Neither proves legal registration; manual Superadmin review is required.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function reviewHospitalDecision(req, res, next) {
  try {
    const { hospitalId } = req.params;
    const { decision, notes } = hospitalDecisionSchema.parse(req.body);

    const hospital = await selectOne('hospitals', { id: hospitalId });
    if (!hospital) {
      return res.status(404).json({ error: 'Hospital application not found.' });
    }

    const previousStatus = hospital.verification_status;
    const now = new Date().toISOString();
    const updatedHospital = await updateById('hospitals', hospital.id, {
      verification_status: decision,
      verification_notes: notes,
      verified_by: decision === 'VERIFIED' ? req.user.id : hospital.verified_by,
      verified_at: decision === 'VERIFIED' ? now : hospital.verified_at,
      updated_at: now,
    });

    const historyEntry = await insertRow(
      'hospital_verification_history',
      {
        id: uuidv4(),
        hospital_id: hospital.id,
        previous_status: previousStatus,
        new_status: decision,
        reviewer_id: req.user.id,
        decision_notes: notes,
        created_at: now,
      },
      { prepend: true }
    );

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'HOSPITAL_VERIFICATION_DECISION',
      entityType: 'hospital',
      entityId: hospital.id,
      previousValue: { verification_status: previousStatus },
      newValue: { verification_status: decision },
      reason: notes,
    });

    await createNotificationRecord({
      userId: hospital.admin_user_id,
      category: 'VERIFICATION',
      title: `Hospital Verification Status Updated: ${decision.replace(/_/g, ' ')}`,
      message: notes,
      relatedEntityType: 'hospital',
      relatedEntityId: hospital.id,
    });

    return res.json({
      hospital: updatedHospital || { ...hospital, verification_status: decision, verification_notes: notes },
      historyEntry,
      message: `Hospital status updated from ${previousStatus} to ${decision}.`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function runHospitalDocumentOcr(req, res, next) {
  try {
    const { hospitalId, docId } = req.params;
    const doc = await findHospitalDocumentById(docId, hospitalId);
    if (!doc) {
      return res.status(404).json({ error: 'Hospital document not found.' });
    }

    let ocrText = doc.ocr_text;
    let ocrConfidence = doc.ocr_confidence;

    if (doc.storage_path) {
      const buffer = await downloadPrivateFileBuffer({
        storagePath: doc.storage_path,
        bucketType: 'hospital',
      });
      const extraction = await extractDocumentText({
        buffer,
        mimeType: doc.mime_type,
        fileName: doc.file_name,
      });
      ocrText = extraction.text || ocrText || 'No readable text detected by OCR.';
      ocrConfidence = extraction.confidence ?? ocrConfidence;
    }

    const ocrNote = 'OCR extracts text only and does not verify legal registration or document authenticity.';
    const updatedDoc = await updateById('hospital_documents', doc.id, {
      ocr_text: ocrText,
      ocr_confidence: ocrConfidence,
      ocr_note: ocrNote,
    });

    await recordAuditLogEntry({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: 'HOSPITAL_DOCUMENT_OCR_REVIEWED',
      entityType: 'hospital_document',
      entityId: doc.id,
      newValue: { ocr_confidence: ocrConfidence },
      reason: 'Superadmin triggered OCR text extraction review.',
    });

    return res.json({ document: updatedDoc || { ...doc, ocr_text: ocrText, ocr_confidence: ocrConfidence, ocr_note: ocrNote } });
  } catch (err) {
    return next(err);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(5, Number(req.query.limit || 25)));
    const entityType = req.query.entity_type ? String(req.query.entity_type) : undefined;
    const filters = entityType ? { entity_type: entityType } : {};

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    const [total, rawItems] = await Promise.all([
      countRows('audit_logs', { filters }),
      selectRows('audit_logs', {
        filters,
        orderBy: 'created_at',
        ascending: false,
        range: { from, to },
      }),
    ]);

    const actorIds = [...new Set(rawItems.map((l) => l.actor_user_id).filter(Boolean))];
    const profiles = actorIds.length
      ? await selectRows('profiles', { inFilters: { id: actorIds } })
      : [];
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const items = rawItems.map((l) => ({
      ...l,
      actor_name:
        profileMap.get(l.actor_user_id)?.full_name || (l.actor_user_id === 'demo-admin' ? 'Admin' : 'System'),
    }));

    return res.json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
}
