import React, { useEffect, useState, useCallback } from 'react';
import { Routes, Route } from 'react-router-dom';
import {
  ShieldCheck,
  Building2,
  ClipboardList,
  FileSearch,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  PauseCircle,
  ScanText,
  History,
  Stethoscope,
  ExternalLink,
} from 'lucide-react';
import PortalLayout from '../../layouts/PortalLayout.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import {
  StatCard,
  BannerNotice,
  LoadingSpinner,
  EmptyState,
  Modal,
} from '../../components/common/UIPrimitives.jsx';
import { api } from '../../services/api.js';

const NAV_ITEMS = [
  { to: '/superadmin', label: 'Hospital Verification', icon: Building2, end: true },
  { to: '/superadmin/doctors', label: 'Doctors & Affiliations', icon: Stethoscope },
  { to: '/superadmin/audit-logs', label: 'Audit Logs', icon: ClipboardList },
];

function SuperadminVerificationView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [selectedHospitalId, setSelectedHospitalId] = useState(null);
  const [decision, setDecision] = useState('VERIFIED');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [docModal, setDocModal] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const res = await api.superadminOverview();
      setData(res);
      setSelectedHospitalId((prev) => prev || res.hospitals?.[0]?.id || null);
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingSpinner label="Loading hospital verification queue..." />;
  if (!data) {
    return (
      <div className="space-y-4">
        <BannerNotice variant="danger" title="Unable to Load Superadmin Verification Queue">
          {feedback?.text || 'Failed to load hospital overview.'}
        </BannerNotice>
        <button type="button" onClick={loadData} className="ew-btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  const hospitals = data.hospitals || [];
  const filtered =
    filterStatus === 'ALL'
      ? hospitals
      : hospitals.filter((h) => h.verification_status === filterStatus);
  const selected = hospitals.find((h) => h.id === selectedHospitalId) || filtered[0] || null;

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.superadminDecision(selected.id, { decision, notes });
      setFeedback({ type: 'success', text: res.message });
      setNotes('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenHospitalDoc = async (doc) => {
    try {
      const res = await api.signedDocumentUrl(doc.id, 'hospital');
      if (res.signedUrl) {
        window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
      } else {
        setDocModal({ ...doc, ...res });
      }
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  const handleRunOcr = async (hospitalId, docId) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.superadminRunOcr(hospitalId, docId);
      setFeedback({
        type: 'info',
        text: 'OCR text extraction refreshed. Remember: OCR does not prove legal document authenticity.',
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <BannerNotice variant="info" title="Manual Hospital Verification Responsibility">
        {data.complianceNotice}
      </BannerNotice>

      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total Hospitals" value={data.stats.totalHospitals} icon={Building2} tone="navy" />
        <StatCard label="Verified" value={data.stats.verified} icon={CheckCircle2} tone="teal" />
        <StatCard
          label="Pending / Review"
          value={data.stats.pending + data.stats.underReview}
          icon={Clock}
          tone="amber"
        />
        <StatCard label="Needs Info" value={data.stats.needsMoreInfo} icon={AlertTriangle} tone="amber" />
        <StatCard
          label="Rejected / Suspended"
          value={data.stats.rejected + data.stats.suspended}
          icon={PauseCircle}
          tone="rose"
        />
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {['ALL', 'PENDING', 'UNDER_REVIEW', 'NEEDS_MORE_INFORMATION', 'VERIFIED', 'REJECTED', 'SUSPENDED'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              filterStatus === st
                ? 'bg-gradient-to-r from-skybrand-500 to-skybrand-600 text-white shadow-skybtn'
                : 'border border-skybrand-200 bg-white text-slate-600 hover:bg-skybrand-50'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Split Queue & Review Dossier */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Queue List */}
        <div className="lg:col-span-5 space-y-3 min-w-0">
          {filtered.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No hospitals in this status"
              description="Try switching the status filter above."
            />
          ) : (
            filtered.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  setSelectedHospitalId(h.id);
                  setDecision(h.verification_status === 'VERIFIED' ? 'SUSPENDED' : 'VERIFIED');
                }}
                className={`w-full ew-card p-4 text-left transition ${
                  selected?.id === h.id ? 'border-skybrand-500 ring-1 ring-skybrand-500 bg-skybrand-50/50' : 'hover:bg-skybrand-50/30'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-navy-900 break-words">{h.name}</p>
                    <p className="mt-0.5 text-xs text-slate-500 break-words">
                      {h.city}, {h.state} • Reg: {h.registration_number}
                    </p>
                  </div>
                  <StatusBadge status={h.verification_status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-3 text-[11px] text-slate-500">
                  <span>Email OTP: {h.email_verified ? 'Verified' : 'Unverified'}</span>
                  <span>Phone OTP: {h.phone_verified ? 'Verified' : 'Unverified'}</span>
                  <span>Docs: {h.documents?.length || 0}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Review Dossier */}
        <div className="lg:col-span-7 min-w-0">
          {selected ? (
            <div className="ew-card p-4 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold text-navy-900 break-words">{selected.name}</h2>
                  <p className="text-xs text-slate-500 break-words">
                    Admin: {selected.admin_name} ({selected.admin_email}) • {selected.contact_phone}
                  </p>
                </div>
                <StatusBadge status={selected.verification_status} />
              </div>

              {/* Registration & Contact Verification Grid */}
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">Clinical Registration No.</p>
                  <p className="mt-1 font-mono font-bold text-navy-900">{selected.registration_number}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">HFR ID (Self-Reported)</p>
                  <p className="mt-1 font-mono font-bold text-navy-900">{selected.hfr_id || 'Not provided'}</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">Contact Channel Verification (OTP)</p>
                  <p className="mt-1 font-semibold text-navy-900">
                    Email: {selected.email_verified ? 'Confirmed' : 'Pending'} • Mobile:{' '}
                    {selected.phone_verified ? 'Confirmed' : 'Pending'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-500">Confirms channel control only, not legal entity.</p>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold text-slate-500">Address</p>
                  <p className="mt-1 text-navy-900">
                    {selected.address_line}, {selected.city}, {selected.state}
                  </p>
                </div>
              </div>

              {/* Submitted Documents & OCR Output */}
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <FileSearch className="h-4 w-4 text-navy-700" />
                  Submitted Verification Documents &amp; OCR Text
                </h3>
                {selected.documents?.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    No registration documents uploaded yet. You may request more information from the hospital.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {selected.documents.map((doc) => (
                      <div key={doc.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-navy-900 break-all">{doc.file_name}</p>
                            <p className="text-[11px] text-slate-500">
                              Type: {doc.document_type} • OCR Confidence: {doc.ocr_confidence ?? 'N/A'}%
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenHospitalDoc(doc)}
                              className="ew-btn-secondary px-3 py-1.5 text-xs"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              View File
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRunOcr(selected.id, doc.id)}
                              className="ew-btn-secondary px-3 py-1.5 text-xs"
                            >
                              <ScanText className="h-3.5 w-3.5" />
                              Re-run OCR
                            </button>
                          </div>
                        </div>
                        <pre className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                          {doc.ocr_text || 'No OCR text available.'}
                        </pre>
                        <p className="mt-1.5 text-[10px] text-amber-700">{doc.ocr_note}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manual Decision Form */}
              <form onSubmit={handleDecisionSubmit} className="rounded-xl border border-navy-200 bg-navy-50/40 p-4 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <ShieldCheck className="h-4 w-4 text-navy-700" />
                  Administrative Verification Decision
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="ew-label">Set Status</label>
                    <select className="ew-input" value={decision} onChange={(e) => setDecision(e.target.value)}>
                      <option value="VERIFIED">VERIFIED — Activate Hospital Access</option>
                      <option value="UNDER_REVIEW">UNDER REVIEW</option>
                      <option value="NEEDS_MORE_INFORMATION">NEEDS MORE INFORMATION</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="SUSPENDED">SUSPENDED — Pause Privileged Access</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="ew-label">Verification Reason / Audit Notes (Required)</label>
                    <textarea
                      required
                      minLength={4}
                      rows={2}
                      className="ew-input"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Document what was checked manually (e.g., registration certificate number matches state records, signatory confirmed)..."
                    />
                  </div>
                </div>
                <button type="submit" disabled={busy} className="ew-btn-primary">
                  {busy ? 'Recording Decision...' : `Submit Decision (${decision.replace(/_/g, ' ')})`}
                </button>
              </form>

              {/* Verification History */}
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <History className="h-4 w-4 text-slate-500" />
                  Verification History
                </h3>
                <div className="mt-2 space-y-2">
                  {(selected.verification_history || []).map((item) => (
                    <div key={item.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-navy-900">
                          {item.previous_status ? `${item.previous_status} → ` : ''}
                          {item.new_status}
                        </span>
                        <p className="text-slate-600 break-words">{item.decision_notes}</p>
                        <p className="text-[10px] text-slate-400">By {item.reviewer_name}</p>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <EmptyState icon={Building2} title="Select a hospital application to review" />
          )}
        </div>
      </div>

      <Modal open={Boolean(docModal)} onClose={() => setDocModal(null)} title={docModal?.file_name || 'Hospital Document'}>
        <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
          {docModal?.inlineText || docModal?.ocr_text || 'Document preview unavailable.'}
        </pre>
      </Modal>
    </div>
  );
}

function SuperadminDoctorsView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.superadminOverview();
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load doctor & hospital directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDoctors();
  }, [loadDoctors]);

  if (loading) return <LoadingSpinner label="Loading doctors and hospital affiliations..." />;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <BannerNotice variant="danger" title="Unable to Load Doctors Directory">
          {error || 'No directory data returned.'}
        </BannerNotice>
        <button type="button" onClick={loadDoctors} className="ew-btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  const doctors = data.doctors || [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Registered Doctors" value={data.stats?.totalDoctors || doctors.length} icon={Stethoscope} tone="navy" />
        <StatCard label="Verified Hospitals" value={data.stats?.verified || 0} icon={Building2} tone="teal" />
        <StatCard label="Registered Patients" value={data.stats?.totalPatients || 0} icon={ShieldCheck} tone="slate" />
      </div>

      <div className="ew-card p-4 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Doctors &amp; Hospital Affiliations</h2>
          <p className="text-xs text-slate-500">
            Live directory of registered physicians, clinical registration numbers, active hospital affiliations, and assigned patients.
          </p>
        </div>

        {doctors.length === 0 ? (
          <EmptyState icon={Stethoscope} title="No doctors registered yet" description="Registered doctors will appear here once created." />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Registration &amp; Specialty</th>
                  <th className="px-4 py-3">Hospital Affiliations</th>
                  <th className="px-4 py-3">Active Patients</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {doctors.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-navy-900">{doc.full_name}</p>
                      <p className="text-[11px] text-slate-500">{doc.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-800">{doc.specialization}</p>
                      <p className="font-mono text-[11px] text-slate-500">{doc.medical_registration_number}</p>
                    </td>
                    <td className="px-4 py-3">
                      {doc.affiliations?.length ? (
                        <div className="space-y-1">
                          {doc.affiliations.map((aff) => (
                            <div key={aff.id} className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-slate-800">{aff.hospital_name}</span>
                              <span className="text-[10px] text-slate-400">({aff.department})</span>
                              <StatusBadge status={aff.status} />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">No hospital affiliations</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-navy-900">{doc.active_patients_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function SuperadminAuditLogsView() {
  const [logsData, setLogsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.superadminAuditLogs(page);
      setLogsData(res);
    } catch (err) {
      setError(err.message || 'Unable to load platform audit logs.');
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  if (loading) return <LoadingSpinner label="Loading platform audit trail..." />;
  if (error) {
    return (
      <div className="space-y-4">
        <BannerNotice variant="danger" title="Unable to Load Audit Logs">
          {error}
        </BannerNotice>
        <button type="button" onClick={loadLogs} className="ew-btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-navy-900">Medical &amp; Administrative Audit Trail</h2>
          <p className="text-xs text-slate-500">
            Immutable record of hospital verifications, doctor approvals, prescription edits, and caregiver handovers.
          </p>
        </div>
      </div>

      <div className="ew-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor &amp; Role</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Reason &amp; Changes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {(logsData?.items || []).map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                  {new Date(log.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-navy-900">{log.actor_name}</p>
                  <p className="text-[10px] text-slate-500">{log.actor_role}</p>
                </td>
                <td className="px-4 py-3 font-mono font-semibold text-navy-800">{log.action}</td>
                <td className="px-4 py-3 text-slate-600">{log.entity_type}</td>
                <td className="px-4 py-3 max-w-md">
                  <p className="text-slate-800">{log.reason || '—'}</p>
                  {log.new_value && (
                    <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                      New: {JSON.stringify(log.new_value)}
                    </p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {logsData?.pagination?.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="ew-btn-secondary px-3 py-1.5 text-xs"
          >
            Previous
          </button>
          <span className="text-xs text-slate-600">
            Page {page} of {logsData.pagination.totalPages}
          </span>
          <button
            disabled={page >= logsData.pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="ew-btn-secondary px-3 py-1.5 text-xs"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export default function SuperadminPortal() {
  return (
    <PortalLayout
      portalTitle="Superadmin Portal"
      portalSubtitle="Platform Administration, Hospital Verification & Audit Oversight"
      brandSubtitle="Platform Oversight"
      trustMessage="Verified Governance & Full Audit Trail."
      navItems={NAV_ITEMS}
    >
      <Routes>
        <Route index element={<SuperadminVerificationView />} />
        <Route path="doctors" element={<SuperadminDoctorsView />} />
        <Route path="audit-logs" element={<SuperadminAuditLogsView />} />
      </Routes>
    </PortalLayout>
  );
}
