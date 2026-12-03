import React, { useEffect, useState, useCallback } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  FileUp,
  UserPlus,
  CheckCircle2,
  ShieldAlert,
  Copy,
  Check,
  Lock,
  MailCheck,
  ClipboardCheck,
  Sparkles,
  ArrowRight,
  CalendarCheck,
  Clock,
  Stethoscope,
  FileCheck2,
} from 'lucide-react';
import PortalLayout from '../../layouts/PortalLayout.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import {
  StatCard,
  BannerNotice,
  LoadingSpinner,
  Modal,
} from '../../components/common/UIPrimitives.jsx';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/hospital', label: 'Hospital Dashboard', icon: Building2, end: true },
  { to: '/hospital/coordination', label: 'Doctors & Patients', icon: Users },
];

function HospitalSilhouetteIllustration() {
  return (
    <svg className="hidden md:block h-24 w-44 shrink-0 text-skybrand-300" viewBox="0 0 180 96" fill="none">
      <rect x="34" y="28" width="112" height="62" rx="10" fill="#E8F1FF" />
      <rect x="64" y="12" width="52" height="78" rx="8" fill="#D1E4FF" />
      <rect x="85" y="20" width="10" height="22" rx="2" fill="#2589FF" />
      <rect x="79" y="26" width="22" height="10" rx="2" fill="#2589FF" />
      <rect x="44" y="42" width="12" height="12" rx="3" fill="#FFFFFF" />
      <rect x="44" y="60" width="12" height="12" rx="3" fill="#FFFFFF" />
      <rect x="124" y="42" width="12" height="12" rx="3" fill="#FFFFFF" />
      <rect x="124" y="60" width="12" height="12" rx="3" fill="#FFFFFF" />
      <rect x="78" y="66" width="24" height="24" rx="4" fill="#FFFFFF" />
      <circle cx="20" cy="68" r="10" fill="#DBEAFE" />
      <rect x="18" y="76" width="4" height="14" rx="2" fill="#93C5FD" />
      <circle cx="160" cy="68" r="10" fill="#DBEAFE" />
      <rect x="158" y="76" width="4" height="14" rx="2" fill="#93C5FD" />
    </svg>
  );
}

function ClipboardShieldIllustration() {
  return (
    <svg className="hidden sm:block h-28 w-28 shrink-0" viewBox="0 0 120 120" fill="none">
      <circle cx="60" cy="64" r="46" fill="#EFF6FF" />
      <rect x="26" y="22" width="52" height="72" rx="10" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="2.5" />
      <rect x="40" y="16" width="24" height="12" rx="6" fill="#60A5FA" />
      <path d="M36 42L40 46L47 38" stroke="#2589FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="52" y="40" width="18" height="4" rx="2" fill="#DBEAFE" />
      <path d="M36 56L40 60L47 52" stroke="#2589FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="52" y="54" width="18" height="4" rx="2" fill="#DBEAFE" />
      <path d="M36 70L40 74L47 66" stroke="#2589FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="52" y="68" width="18" height="4" rx="2" fill="#DBEAFE" />
      <path
        d="M84 52L102 59V73C102 84.5 94.2 94.4 84 98C73.8 94.4 66 84.5 66 73V59L84 52Z"
        fill="#2589FF"
      />
      <path d="M77 74L82 79L92 68" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HospitalVerificationDashboard({ data, reload }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const hospital = data.hospital;
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [docType, setDocType] = useState('REGISTRATION_CERTIFICATE');
  const [docFile, setDocFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [docModal, setDocModal] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: hospital.name,
    hfr_id: hospital.hfr_id || '',
    contact_phone: hospital.contact_phone || '',
    address_line: hospital.address_line || '',
    city: hospital.city || '',
    state: hospital.state || '',
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setProfileForm({
      name: hospital.name || '',
      hfr_id: hospital.hfr_id || '',
      contact_phone: hospital.contact_phone || '',
      address_line: hospital.address_line || '',
      city: hospital.city || '',
      state: hospital.state || '',
    });
  }, [hospital.name, hospital.hfr_id, hospital.contact_phone, hospital.address_line, hospital.city, hospital.state]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  const handleRequestEmailOtp = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.hospitalRequestEmailOtp({});
      setOtpCooldown(Number(res.resendCooldownSeconds || 60));
      setFeedback({ type: 'info', text: res.message });
    } catch (err) {
      if (err.payload?.retryAfterSeconds) {
        setOtpCooldown(Number(err.payload.retryAfterSeconds));
      }
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEmailOtp = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.hospitalVerifyEmailOtp({ otp: otpCode.trim() });
      setOtpCode('');
      setFeedback({ type: 'success', text: res.notice });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDoc = async (doc) => {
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

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('document_type', docType);
      if (docFile) fd.append('file', docFile);
      if (pastedText.trim()) fd.append('pasted_text', pastedText.trim());
      const res = await api.hospitalUploadDoc(fd);
      setFeedback({
        type: 'success',
        text: `Uploaded "${res.document.file_name}" (Extraction: ${res.extractionMethod}). Sent to Superadmin review queue.`,
      });
      setDocFile(null);
      setPastedText('');
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.hospitalUpdateProfile(profileForm);
      setFeedback({ type: 'success', text: 'Hospital profile updated.' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const verifiedDoctorsCount = (data.affiliations || []).filter((a) => a.status === 'ACTIVE').length;
  const linkedPatientsCount = (data.recoveryCases || []).length;
  const pendingCodesCount =
    (data.doctorInvitations || []).filter((i) => i.status === 'PENDING').length +
    (data.patientInvitations || []).filter((i) => i.status === 'PENDING').length;

  const recentEvents = [
    ...(data.verificationHistory || []).map((v) => ({
      id: `vh-${v.id}`,
      title: `Verification update: ${v.new_status.replace(/_/g, ' ')}`,
      time: v.created_at,
    })),
    ...(data.documents || []).map((d) => ({
      id: `doc-${d.id}`,
      title: `Registration file submitted — ${d.file_name}`,
      time: d.created_at,
    })),
    ...(data.doctorInvitations || []).map((i) => ({
      id: `di-${i.id}`,
      title: `Doctor invited — ${i.doctor_name} (${i.status})`,
      time: i.created_at,
    })),
    ...(data.patientInvitations || []).map((i) => ({
      id: `pi-${i.id}`,
      title: `Discharge linking code issued for ${i.patient_name || 'Patient'}`,
      time: i.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.time) - new Date(a.time))
    .slice(0, 4);

  const steps = [
    { label: 'Hospital Registered', done: true },
    { label: 'Email OTP Verified', done: Boolean(hospital.email_verified) },
    { label: 'Registration Docs Submitted', done: (data.documents || []).length > 0 },
    { label: 'Superadmin Verified', done: hospital.verification_status === 'VERIFIED' },
  ];

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const quickActions = [
    {
      icon: Building2,
      title: 'Hospital Verification',
      desc: hospital.email_verified ? 'Manage facility details' : 'Verify email OTP & docs',
      onClick: () => scrollToSection('facility-verification'),
    },
    {
      icon: Stethoscope,
      title: 'Register Doctors',
      desc: 'Create doctor & activation token',
      onClick: () => navigate('/hospital/coordination'),
    },
    {
      icon: Users,
      title: 'Register Patients',
      desc: 'Onboard & assign recovery care',
      onClick: () => navigate('/hospital/coordination'),
    },
    {
      icon: UserPlus,
      title: 'Assign Patients',
      desc: 'Allocate to doctors',
      onClick: () => navigate('/hospital/coordination'),
    },
    {
      icon: CalendarCheck,
      title: 'Coordination Status',
      desc: 'View recovery cases',
      onClick: () => navigate('/hospital/coordination'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Banner matching Prototype 1 */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-skybrand-50 via-white to-skybrand-100/70 border border-skybrand-100 px-4 py-4 sm:px-6 sm:py-5 shadow-card">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Welcome, {user?.full_name?.split(' ')[0] || 'Hospital'} Admin!
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your hospital operations, verification, and care-team coordination with ease.
          </p>
        </div>
        <HospitalSilhouetteIllustration />
      </div>

      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}

      {/* 3 KPI Cards matching Prototype 1 */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Verified Doctors"
          value={verifiedDoctorsCount}
          icon={Stethoscope}
          tone="navy"
          badge={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
        />
        <StatCard
          label="Linked Patients"
          value={linkedPatientsCount}
          icon={Users}
          tone="teal"
        />
        <StatCard
          label="Pending Invite Codes"
          value={pendingCodesCount}
          helper={`Status: ${hospital.verification_status.replace(/_/g, ' ')}`}
          icon={CalendarCheck}
          tone="navy"
        />
      </div>

      {/* Quick Actions Row matching Prototype 1 */}
      <div className="ew-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-skybrand-500" />
            <h2 className="text-base font-bold text-navy-900">Quick Actions</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/hospital/coordination')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
          >
            Open Coordination <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.title}
                type="button"
                onClick={qa.onClick}
                className="group flex flex-col items-center justify-between rounded-2xl border border-skybrand-100 bg-skybrand-50/60 p-4 text-center transition hover:border-skybrand-300 hover:bg-skybrand-100/60"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-skybrand-600 shadow-xs transition group-hover:scale-105">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="mt-3">
                  <p className="text-xs font-bold text-navy-900">{qa.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{qa.desc}</p>
                </div>
                <span className="mt-3 flex h-6 w-6 items-center justify-center rounded-full bg-skybrand-200/70 text-skybrand-700 transition group-hover:bg-skybrand-500 group-hover:text-white">
                  <ArrowRight className="h-3 w-3" />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Activity Card matching Prototype 1 */}
      <div className="ew-card p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-skybrand-600" />
                <h2 className="text-base font-bold text-navy-900">Recent Activity</h2>
              </div>
              <StatusBadge status={hospital.verification_status} />
            </div>

            {recentEvents.length === 0 ? (
              <p className="text-xs text-slate-500">No hospital activity recorded yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {recentEvents.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-skybrand-500" />
                    <div>
                      <p className="text-xs font-semibold text-navy-900">{ev.title}</p>
                      <p className="text-[11px] text-slate-400">{new Date(ev.time).toLocaleString()}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <ClipboardShieldIllustration />
        </div>
      </div>

      {/* Verification Status & Onboarding Steps */}
      {hospital.verification_status !== 'VERIFIED' ? (
        <BannerNotice
          variant="warning"
          title={`Verification Status: ${hospital.verification_status.replace(/_/g, ' ')}`}
        >
          {hospital.verification_notes || 'Complete email OTP verification and upload registration documents.'} Privileged
          hospital functions unlock automatically once Everwell Superadmin verifies your hospital.
        </BannerNotice>
      ) : (
        <BannerNotice variant="success" title="Hospital Verified — Full Coordination Access Active">
          Verified on {hospital.verified_at ? new Date(hospital.verified_at).toLocaleDateString() : 'record'}. You can
          invite doctors, confirm affiliations, and generate patient discharge codes.
        </BannerNotice>
      )}

      <div id="facility-verification" className="ew-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-bold text-navy-900">Hospital Verification Progress</h2>
          <StatusBadge status={hospital.verification_status} />
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          {steps.map((s, idx) => (
            <div
              key={s.label}
              className={`rounded-2xl border p-3.5 text-xs ${
                s.done
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-skybrand-100 bg-skybrand-50/40 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    s.done ? 'bg-emerald-500 text-white' : 'bg-skybrand-200 text-navy-800'
                  }`}
                >
                  {s.done ? '✓' : idx + 1}
                </span>
                <span>{s.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Facility Details + Email OTP + Document Upload */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-6">
          <form onSubmit={handleSaveProfile} className="ew-card p-6 space-y-4">
            <h3 className="text-base font-bold text-navy-900">Facility Details</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="ew-label">Hospital Name</label>
                <input
                  className="ew-input"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                />
              </div>
              <div>
                <label className="ew-label">Registration Number (Locked)</label>
                <input className="ew-input bg-skybrand-50/50" value={hospital.registration_number} disabled />
              </div>
              <div>
                <label className="ew-label">HFR ID (Optional)</label>
                <input
                  className="ew-input"
                  value={profileForm.hfr_id}
                  onChange={(e) => setProfileForm({ ...profileForm, hfr_id: e.target.value })}
                />
              </div>
              <div>
                <label className="ew-label">Contact Phone</label>
                <input
                  className="ew-input"
                  value={profileForm.contact_phone}
                  onChange={(e) => setProfileForm({ ...profileForm, contact_phone: e.target.value })}
                />
              </div>
              <div>
                <label className="ew-label">City</label>
                <input
                  className="ew-input"
                  value={profileForm.city}
                  onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="ew-label">Address</label>
                <input
                  className="ew-input"
                  value={profileForm.address_line}
                  onChange={(e) => setProfileForm({ ...profileForm, address_line: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" disabled={busy} className="ew-btn-primary">
              Save Facility Profile
            </button>
          </form>

          {/* Real Email OTP Verification */}
          <form onSubmit={handleVerifyEmailOtp} className="ew-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <MailCheck className="h-4 w-4 text-skybrand-600" />
                Hospital Email OTP Verification
              </h3>
              {hospital.email_verified && <StatusBadge status="VERIFIED" customLabel="Email Confirmed" />}
            </div>
            <p className="text-xs text-slate-500">
              {hospital.email_verified
                ? `Verified email: ${hospital.contact_email}. Email verification confirms inbox control only; Superadmin approval is still required.`
                : `Request a 6-digit verification code sent to ${hospital.contact_email}. Codes expire in 5 minutes and cannot be reused.`}
            </p>
            {!hospital.email_verified && (
              <div className="flex flex-wrap gap-2">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  pattern="\d{6}"
                  className="ew-input max-w-[170px] font-mono tracking-widest"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                />
                <button type="submit" disabled={busy || otpCode.length !== 6} className="ew-btn-primary">
                  Verify Email OTP
                </button>
                <button
                  type="button"
                  disabled={busy || otpCooldown > 0}
                  onClick={handleRequestEmailOtp}
                  className="ew-btn-secondary"
                >
                  {otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Send / Resend OTP'}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Document Upload & Verification History */}
        <div className="lg:col-span-6 space-y-6">
          <form onSubmit={handleUploadDoc} className="ew-card p-6 space-y-4">
            <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <FileUp className="h-4 w-4 text-skybrand-600" />
              Upload Registration Documents (Private Storage + OCR)
            </h3>
            <div>
              <label className="ew-label">Document Type</label>
              <select className="ew-input" value={docType} onChange={(e) => setDocType(e.target.value)}>
                <option value="REGISTRATION_CERTIFICATE">Clinical Establishment Registration Certificate</option>
                <option value="HFR_PROOF">HFR Registration Proof</option>
                <option value="NABH_CERT">NABH / Quality Accreditation</option>
                <option value="ID_PROOF">Authorized Signatory ID</option>
              </select>
            </div>
            <div>
              <label className="ew-label">Upload PDF, PNG, JPG, or TXT</label>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-skybrand-50 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-skybrand-700 hover:file:bg-skybrand-100"
              />
            </div>
            <div>
              <label className="ew-label">Or Paste Registration Certificate Text</label>
              <textarea
                rows={3}
                className="ew-input"
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste registration certificate text if testing without a local PDF..."
              />
            </div>
            <button type="submit" disabled={busy || (!docFile && !pastedText.trim())} className="ew-btn-teal">
              Upload &amp; Submit for Superadmin Review
            </button>

            {(data.documents || []).length > 0 && (
              <div className="border-t border-skybrand-100 pt-3 space-y-2">
                <p className="text-xs font-semibold text-slate-600">Submitted Files ({data.documents.length})</p>
                {data.documents.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl bg-skybrand-50/50 border border-skybrand-100 px-3 py-2 text-xs flex flex-wrap justify-between items-center gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-navy-900 break-all">{d.file_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {d.document_type} • OCR confidence: {d.ocr_confidence ?? 'N/A'}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenDoc(d)}
                      className="ew-btn-secondary px-2.5 py-1 text-[11px] shrink-0"
                    >
                      View File
                    </button>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="ew-card p-6">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900 mb-3">
              <FileCheck2 className="h-4 w-4 text-skybrand-600" />
              Verification History
            </h3>
            <div className="space-y-2">
              {(data.verificationHistory || []).map((v) => (
                <div key={v.id} className="rounded-xl bg-skybrand-50/40 border border-skybrand-100 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-navy-900">{v.new_status.replace(/_/g, ' ')}</span>
                    <span className="text-[10px] text-slate-400">{new Date(v.created_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{v.decision_notes}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Modal open={Boolean(docModal)} onClose={() => setDocModal(null)} title={docModal?.file_name || 'Hospital Document'}>
        <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-4 font-mono text-xs text-slate-100">
          {docModal?.inlineText || docModal?.ocr_text || 'Document text preview unavailable.'}
        </pre>
      </Modal>
    </div>
  );
}

function HospitalCoordinationView({ data, reload }) {
  const isVerified = data.isVerified;
  const [doctorForm, setDoctorForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    medical_registration_number: '',
    specialization: '',
    qualifications: 'MBBS, MD',
    department: 'Cardiology',
  });
  const [patientForm, setPatientForm] = useState({
    patient_name: '',
    patient_email: '',
    patient_phone: '',
    preferred_language: 'en',
    doctor_id: data.affiliations?.find((a) => a.status === 'ACTIVE')?.doctor_id || '',
    admission_reference: '',
  });
  const [docInviteForm, setDocInviteForm] = useState({ doctor_name: '', doctor_email: '', department: 'Cardiology' });
  const [showInviteExistingDoctor, setShowInviteExistingDoctor] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    const firstActiveDocId = data.affiliations?.find((a) => a.status === 'ACTIVE')?.doctor_id || '';
    setPatientForm((prev) => (prev.doctor_id ? prev : { ...prev, doctor_id: firstActiveDocId }));
  }, [data.affiliations]);

  const copyText = (val) => {
    navigator.clipboard?.writeText(val);
    setCopiedCode(val);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  if (!isVerified) {
    return (
      <div className="ew-card p-8 text-center max-w-xl mx-auto">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-navy-900">Verification Required for Coordination Tools</h2>
        <p className="mt-2 text-sm text-slate-600">
          Your hospital status is currently <strong>{data.hospital.verification_status.replace(/_/g, ' ')}</strong>.
          Only verified hospitals can register doctors, confirm affiliations, or onboard patients.
        </p>
      </div>
    );
  }

  const activeAffiliations = (data.affiliations || []).filter((a) => a.status === 'ACTIVE');

  const handleRegisterDoctor = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.hospitalCreateDoctor(doctorForm);
      setFeedback({
        type: 'success',
        text: `${res.message} Activation Token: ${res.activation?.token} (User sets their own password at /activate).`,
      });
      setDoctorForm({
        full_name: '',
        email: '',
        phone: '',
        medical_registration_number: '',
        specialization: '',
        qualifications: 'MBBS, MD',
        department: 'Cardiology',
      });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleInviteDoctor = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.hospitalCreateDoctorInvite(docInviteForm);
      setFeedback({
        type: 'success',
        text: `Doctor invitation created! Share expiring token: ${res.invitation.token}`,
      });
      setDocInviteForm({ doctor_name: '', doctor_email: '', department: 'Cardiology' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleAffiliationAction = async (id, status) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.hospitalUpdateAffiliation(id, { status });
      setFeedback({ type: 'success', text: `Doctor affiliation marked ${status}.` });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterPatient = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.hospitalCreatePatient(patientForm);
      setFeedback({
        type: 'success',
        text: `${res.message} Share activation code ${res.activation?.code} so the patient can set their password at /activate.`,
      });
      setPatientForm({
        patient_name: '',
        patient_email: '',
        patient_phone: '',
        preferred_language: 'en',
        doctor_id: activeAffiliations[0]?.doctor_id || '',
        admission_reference: '',
      });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Active Affiliated Doctors" value={activeAffiliations.length} icon={Users} tone="navy" />
        <StatCard
          label="Pending Doctor Activations"
          value={(data.doctorInvitations || []).filter((i) => i.status === 'PENDING').length}
          icon={UserPlus}
          tone="teal"
        />
        <StatCard
          label="Hospital Discharge Cases"
          value={(data.recoveryCases || []).length}
          icon={ClipboardCheck}
          tone="navy"
        />
      </div>

      {/* Two Separate Onboarding Forms: Register Doctor & Register Patient */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-navy-900">Register Doctor</h3>
            <button
              type="button"
              onClick={() => setShowInviteExistingDoctor((v) => !v)}
              className="text-xs font-semibold text-skybrand-600 hover:underline"
            >
              {showInviteExistingDoctor ? '← Register New Doctor' : 'Invite Existing Doctor Instead'}
            </button>
          </div>

          {!showInviteExistingDoctor ? (
            <form onSubmit={handleRegisterDoctor} className="space-y-4">
              <p className="text-xs text-slate-500">
                Create a doctor account affiliated with <strong>{data.hospital.name}</strong> and issue a one-time
                activation token so the doctor sets their own password at <code className="font-mono">/activate</code>.
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <div>
                  <label className="ew-label">Doctor Full Name</label>
                  <input
                    required
                    className="ew-input"
                    value={doctorForm.full_name}
                    onChange={(e) => setDoctorForm({ ...doctorForm, full_name: e.target.value })}
                    placeholder="Dr. Full Name"
                  />
                </div>
                <div>
                  <label className="ew-label">Doctor Email</label>
                  <input
                    type="email"
                    required
                    className="ew-input"
                    value={doctorForm.email}
                    onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                    placeholder="dr.name@hospital.org"
                  />
                </div>
                <div>
                  <label className="ew-label">Medical Registration No.</label>
                  <input
                    required
                    className="ew-input"
                    value={doctorForm.medical_registration_number}
                    onChange={(e) => setDoctorForm({ ...doctorForm, medical_registration_number: e.target.value })}
                    placeholder="e.g. MMC-2026-4412"
                  />
                </div>
                <div>
                  <label className="ew-label">Specialization</label>
                  <input
                    required
                    className="ew-input"
                    value={doctorForm.specialization}
                    onChange={(e) => setDoctorForm({ ...doctorForm, specialization: e.target.value })}
                    placeholder="e.g. Cardiology"
                  />
                </div>
                <div>
                  <label className="ew-label">Department</label>
                  <input
                    required
                    className="ew-input"
                    value={doctorForm.department}
                    onChange={(e) => setDoctorForm({ ...doctorForm, department: e.target.value })}
                    placeholder="Cardiology / Orthopedics"
                  />
                </div>
                <div>
                  <label className="ew-label">Phone (Optional)</label>
                  <input
                    className="ew-input"
                    value={doctorForm.phone}
                    onChange={(e) => setDoctorForm({ ...doctorForm, phone: e.target.value })}
                    placeholder="+91-98XXXXXXXX"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className="ew-btn-primary">
                Register Doctor &amp; Issue Activation Token
              </button>
            </form>
          ) : (
            <form onSubmit={handleInviteDoctor} className="space-y-4">
              <p className="text-xs text-slate-500">
                Issue an affiliation invitation token for a doctor who already holds an active Everwell account.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="ew-label">Doctor Name</label>
                  <input
                    required
                    className="ew-input"
                    value={docInviteForm.doctor_name}
                    onChange={(e) => setDocInviteForm({ ...docInviteForm, doctor_name: e.target.value })}
                    placeholder="Dr. Ananya Rao"
                  />
                </div>
                <div>
                  <label className="ew-label">Doctor Email</label>
                  <input
                    type="email"
                    required
                    className="ew-input"
                    value={docInviteForm.doctor_email}
                    onChange={(e) => setDocInviteForm({ ...docInviteForm, doctor_email: e.target.value })}
                    placeholder="dr.name@hospital.org"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="ew-label">Department</label>
                  <input
                    required
                    className="ew-input"
                    value={docInviteForm.department}
                    onChange={(e) => setDocInviteForm({ ...docInviteForm, department: e.target.value })}
                    placeholder="Cardiology / Orthopedics"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className="ew-btn-primary">
                Generate Doctor Invitation Token
              </button>
            </form>
          )}

          {(data.doctorInvitations || []).length > 0 && (
            <div className="border-t border-skybrand-100 pt-3 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Doctor Activation &amp; Invitation Tokens</p>
              {data.doctorInvitations.slice(0, 5).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-skybrand-50/50 border border-skybrand-100 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-navy-900 break-words">
                      {inv.doctor_name} <span className="text-slate-400">({inv.department})</span>
                    </p>
                    <p className="font-mono text-[11px] text-skybrand-700 break-all">{inv.token}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={inv.status} />
                    <button
                      type="button"
                      onClick={() => copyText(inv.token)}
                      className="rounded-lg p-1 text-slate-500 hover:bg-skybrand-100"
                      title="Copy token"
                    >
                      {copiedCode === inv.token ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleRegisterPatient} className="ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <h3 className="text-base font-bold text-navy-900">Register Patient</h3>
          <p className="text-xs text-slate-500">
            Onboard a discharged patient under <strong>{data.hospital.name}</strong>, assign an affiliated physician,
            and generate a single-use activation code so the patient sets their own password.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label className="ew-label">Patient Full Name</label>
              <input
                required
                className="ew-input"
                value={patientForm.patient_name}
                onChange={(e) => setPatientForm({ ...patientForm, patient_name: e.target.value })}
                placeholder="Patient full name"
              />
            </div>
            <div>
              <label className="ew-label">Patient Email</label>
              <input
                type="email"
                required
                className="ew-input"
                value={patientForm.patient_email}
                onChange={(e) => setPatientForm({ ...patientForm, patient_email: e.target.value })}
                placeholder="patient@example.com"
              />
            </div>
            <div>
              <label className="ew-label">Admission Reference</label>
              <input
                required
                className="ew-input"
                value={patientForm.admission_reference}
                onChange={(e) => setPatientForm({ ...patientForm, admission_reference: e.target.value })}
                placeholder="e.g. SHM-2026-1204"
              />
            </div>
            <div>
              <label className="ew-label">Assign Affiliated Doctor</label>
              <select
                required
                className="ew-input"
                value={patientForm.doctor_id}
                onChange={(e) => setPatientForm({ ...patientForm, doctor_id: e.target.value })}
              >
                <option value="">Select doctor...</option>
                {activeAffiliations.map((a) => (
                  <option key={a.id} value={a.doctor_id}>
                    {a.doctor_name} ({a.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="ew-label">Phone (Optional)</label>
              <input
                className="ew-input"
                value={patientForm.patient_phone}
                onChange={(e) => setPatientForm({ ...patientForm, patient_phone: e.target.value })}
                placeholder="+91-98XXXXXXXX"
              />
            </div>
            <div>
              <label className="ew-label">Preferred Language</label>
              <select
                className="ew-input"
                value={patientForm.preferred_language}
                onChange={(e) => setPatientForm({ ...patientForm, preferred_language: e.target.value })}
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
            </div>
          </div>
          <button type="submit" disabled={busy || !patientForm.doctor_id} className="ew-btn-teal">
            Register Patient &amp; Generate Activation Code
          </button>

          {(data.patientInvitations || []).length > 0 && (
            <div className="border-t border-skybrand-100 pt-3 space-y-2">
              <p className="text-xs font-semibold text-slate-500">Issued Patient Activation Codes</p>
              {data.patientInvitations.slice(0, 5).map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-skybrand-50/50 border border-skybrand-100 px-3 py-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-navy-900 break-words">
                      {inv.patient_name} • {inv.admission_reference}
                    </p>
                    <p className="font-mono text-[11px] text-skybrand-700 break-all">
                      {inv.invitation_code} → {inv.doctor_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={inv.status} />
                    <button
                      type="button"
                      onClick={() => copyText(inv.invitation_code)}
                      className="rounded-lg p-1 text-slate-500 hover:bg-skybrand-100"
                    >
                      {copiedCode === inv.invitation_code ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* Affiliated Doctors Table */}
      <div className="ew-card p-4 sm:p-6">
        <h3 className="text-base font-bold text-navy-900 mb-4">Affiliated Doctors</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-skybrand-100 text-xs">
            <thead className="bg-skybrand-50/70 text-left text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Doctor</th>
                <th className="px-4 py-2.5">Department</th>
                <th className="px-4 py-2.5">Registration</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-skybrand-50">
              {(data.affiliations || []).map((a) => (
                <tr key={a.id} className="hover:bg-skybrand-50/30">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900">{a.doctor_name}</p>
                    <p className="text-[11px] text-slate-500">{a.specialization}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{a.department}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{a.medical_registration_number}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    {a.status === 'PENDING_CONFIRMATION' && (
                      <button
                        disabled={busy}
                        onClick={() => handleAffiliationAction(a.id, 'ACTIVE')}
                        className="ew-btn-teal px-3 py-1.5 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Affiliation
                      </button>
                    )}
                    {a.status === 'ACTIVE' && (
                      <button
                        disabled={busy}
                        onClick={() => handleAffiliationAction(a.id, 'REMOVED')}
                        className="ew-btn-danger px-3 py-1.5 text-xs"
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Discharge Coordination Overview (Privacy Boundary Enforced) */}
      <div className="ew-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-base font-bold text-navy-900">Hospital Discharge Coordination Overview</h3>
            <p className="text-xs text-slate-500">
              Privacy-scoped coordination status only. Raw patient prescriptions and personal symptom logs remain
              private between patient and assigned doctor.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-skybrand-50 border border-skybrand-200 px-3 py-1 text-[11px] font-semibold text-skybrand-700">
            <ShieldAlert className="h-3.5 w-3.5" />
            Minimum-Necessary Access
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-skybrand-100 text-xs">
            <thead className="bg-skybrand-50/70 text-left text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Admission Ref</th>
                <th className="px-4 py-2.5">Assigned Doctor</th>
                <th className="px-4 py-2.5">Recovery Plan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-skybrand-50">
              {(data.recoveryCases || []).map((rc) => (
                <tr key={rc.link_id} className="hover:bg-skybrand-50/30">
                  <td className="px-4 py-3 font-semibold text-navy-900">{rc.patient_name}</td>
                  <td className="px-4 py-3 font-mono text-slate-600">{rc.admission_reference}</td>
                  <td className="px-4 py-3 text-slate-700">{rc.assigned_doctor_name}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={rc.recovery_plan_status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function HospitalPortal() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setError('');
      const res = await api.hospitalDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load hospital dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <PortalLayout
      portalTitle="Hospital Portal"
      portalSubtitle={data?.hospital?.name || 'Facility Verification & Discharge Coordination'}
      brandSubtitle="Hospital CareConnect"
      trustMessage="Trusted. Secure. Better Care."
      headerPillLabel={data?.hospital?.name}
      navItems={NAV_ITEMS}
    >
      {loading ? (
        <LoadingSpinner label="Loading hospital workspace..." />
      ) : error || !data ? (
        <div className="space-y-4">
          <BannerNotice variant="danger" title="Unable to Load Hospital Workspace">
            {error || 'No hospital data returned from server.'}
          </BannerNotice>
          <button type="button" onClick={reload} className="ew-btn-secondary">
            Retry
          </button>
        </div>
      ) : (
        <Routes>
          <Route index element={<HospitalVerificationDashboard data={data} reload={reload} />} />
          <Route path="coordination" element={<HospitalCoordinationView data={data} reload={reload} />} />
        </Routes>
      )}
    </PortalLayout>
  );
}
