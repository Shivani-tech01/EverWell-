import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Routes, Route, Link, useParams, useNavigate } from 'react-router-dom';
import {
  Stethoscope,
  Users,
  Building2,
  Calendar,
  FileUp,
  CheckCircle2,
  FileEdit,
  Plus,
  Trash2,
  ArrowLeft,
  Sparkles,
  History,
  Activity,
  AlertTriangle,
  KeyRound,
  FileText,
  ArrowRight,
  Clock,
  HeartPulse,
  Pill,
  Megaphone,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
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
import { useAuth } from '../../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/doctor', label: 'Patients & Drafts', icon: Users, end: true },
  { to: '/doctor/affiliations', label: 'Hospital Affiliations', icon: Building2 },
];

const SAMPLE_DISCHARGE_TEXT = `SAHAYADRI HEART & MULTISPECIALTY HOSPITAL — DISCHARGE SUMMARY
Patient Discharge Date: ${new Date().toISOString().slice(0, 10)}

DIAGNOSIS:
Uncomplicated Laparoscopic Cholecystectomy for Symptomatic Gallstones. Hemodynamically stable at discharge.

DISCHARGE MEDICATIONS:
1. Tab. Cefixime 200 mg - Twice daily after food for 5 days.
2. Tab. Pantoprazole 40 mg - Once daily before breakfast for 10 days.
3. Tab. Paracetamol 650 mg - Twice daily after food for 5 days for post-operative comfort.

DIETARY INSTRUCTIONS:
- Start with soft, low-fat home-cooked meals (khichdi, dal, boiled vegetables, fruits) for the first 7 days.
- Avoid fried, oily, spicy foods and heavy dairy for 2 weeks.
- Drink 2 litres of water daily.

ACTIVITY RESTRICTIONS:
- Short gentle indoor walks for 10 minutes three times a day.
- Avoid lifting weights greater than 5 kg or abdominal exercises for 3 weeks.
- Keep laparoscopic port dressings clean and dry for 5 days.

WARNING SIGNS:
- Fever above 100.4°F, persistent vomiting, yellowing of eyes (jaundice), severe right upper abdominal pain, or pus/redness at incision sites.

FOLLOW-UP SCHEDULE:
- General Surgery OPD wound check and dressing inspection after 7 days.`;

function DoctorBannerIllustration() {
  return (
    <svg className="hidden sm:block h-20 w-24 shrink-0" viewBox="0 0 110 90" fill="none">
      <circle cx="55" cy="48" r="38" fill="#E8F1FF" />
      <circle cx="52" cy="30" r="14" fill="#FDE68A" />
      <path d="M38 28C38 19 45 14 52 14C60 14 66 20 66 28C62 24 44 23 38 28Z" fill="#1E293B" />
      <path d="M26 84C26 62 37 50 52 50C67 50 78 62 78 84H26Z" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="2" />
      <path d="M43 52L52 68L61 52" stroke="#2589FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="74" y="22" width="26" height="22" rx="6" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="1.5" />
      <path d="M82 33C82 30.8 84 29 86.2 30.2C87 30.6 87 30.6 87.8 30.2C90 29 92 30.8 92 33C92 36.2 87 39 87 39C87 39 82 36.2 82 33Z" fill="#2589FF" />
    </svg>
  );
}

function DoctorHomeView({ data, reload }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [aptBusyId, setAptBusyId] = useState(null);
  const [aptError, setAptError] = useState('');

  const handleAppointmentStatus = async (aptId, status) => {
    setAptBusyId(aptId);
    setAptError('');
    try {
      await api.doctorUpdateAppointment(aptId, { status });
      await reload();
    } catch (err) {
      setAptError(err.message || 'Unable to update appointment status.');
    } finally {
      setAptBusyId(null);
    }
  };

  const scheduledApts = (data.appointments || []).filter((a) => a.status === 'SCHEDULED');
  const activePlansCount = (data.assignedPatients || []).filter((p) => p.latest_plan?.status === 'ACTIVE').length;
  const firstPatientId = data.assignedPatients?.[0]?.patient_id;

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const recentFeed = [
    ...(data.pendingDraftPlans || []).map((d) => ({
      id: `draft-${d.id}`,
      text: `Draft recovery plan ready (${d.patient_name})`,
      time: 'Needs Review',
      to: `/doctor/patients/${d.patient_id}`,
    })),
    ...(data.appointments || []).slice(0, 2).map((a) => ({
      id: `apt-${a.id}`,
      text: `Follow-up ${a.status.toLowerCase()} (${a.patient_name})`,
      time: new Date(a.scheduled_at).toLocaleDateString(),
      to: `/doctor/patients/${a.patient_id}`,
    })),
    ...(data.assignedPatients || [])
      .filter((p) => p.latest_checkin)
      .slice(0, 2)
      .map((p) => ({
        id: `chk-${p.patient_id}`,
        text: `Check-in: Pain ${p.latest_checkin.pain_level}/10 (${p.full_name})`,
        time: p.latest_checkin.checkin_date || 'Recent',
        to: `/doctor/patients/${p.patient_id}`,
      })),
  ].slice(0, 4);

  const quickActions = [
    {
      icon: Users,
      title: 'View Patient Records',
      onClick: () => scrollToSection('doctor-patients'),
    },
    {
      icon: Pill,
      title: 'Prescriptions & Drafts',
      onClick: () =>
        data.pendingDraftPlans?.[0]
          ? navigate(`/doctor/patients/${data.pendingDraftPlans[0].patient_id}`)
          : scrollToSection('doctor-patients'),
    },
    {
      icon: FileText,
      title: 'Upload Discharge Note',
      onClick: () =>
        firstPatientId ? navigate(`/doctor/patients/${firstPatientId}`) : scrollToSection('doctor-patients'),
    },
    {
      icon: Calendar,
      title: 'Manage Appointments',
      onClick: () => scrollToSection('doctor-appointments'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Prototype 2 */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-skybrand-50 via-white to-skybrand-100/70 border border-skybrand-100 px-4 py-4 sm:px-6 sm:py-5 shadow-card">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Good morning, {user?.full_name || 'Doctor'}!
          </h1>
          <p className="mt-1 text-sm text-slate-500">Here&apos;s a quick overview of your dashboard.</p>
        </div>
        <div className="hidden md:flex items-center gap-3 text-skybrand-200">
          <span className="text-4xl font-extrabold select-none">+</span>
          <span className="text-2xl font-extrabold select-none">+</span>
        </div>
      </div>

      {/* 4 KPI Cards matching Prototype 2 */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned Patients" value={data.assignedPatients.length} icon={Users} tone="navy" />
        <StatCard label="Scheduled Follow-ups" value={scheduledApts.length} icon={Calendar} tone="teal" />
        <StatCard label="In Recovery (Active)" value={activePlansCount} icon={HeartPulse} tone="navy" />
        <StatCard
          label="Drafts Due Review"
          value={data.pendingDraftPlans.length}
          icon={Clock}
          tone={data.pendingDraftPlans.length > 0 ? 'amber' : 'teal'}
        />
      </div>

      {/* Middle 2-Column Row matching Prototype 2: Quick Actions + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-skybrand-500" />
              <h2 className="text-base font-bold text-navy-900">Quick Actions</h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('doctor-patients')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
            {quickActions.map((qa) => {
              const Icon = qa.icon;
              return (
                <button
                  key={qa.title}
                  type="button"
                  onClick={qa.onClick}
                  className="group flex flex-col items-start justify-between rounded-2xl border border-skybrand-100 bg-skybrand-50/60 p-4 text-left transition hover:border-skybrand-300 hover:bg-skybrand-100/60"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-skybrand-600 shadow-xs">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-xs font-bold text-navy-900 leading-snug">{qa.title}</p>
                  <span className="mt-3 self-end flex h-6 w-6 items-center justify-center rounded-full bg-skybrand-200/80 text-skybrand-700 transition group-hover:bg-skybrand-500 group-hover:text-white">
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 ew-card p-4 sm:p-6 flex flex-col justify-between space-y-3 min-w-0">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-skybrand-600" />
            <h2 className="text-base font-bold text-navy-900">Recent Activity</h2>
          </div>
          {recentFeed.length === 0 ? (
            <p className="text-xs text-slate-500">No patient activity recorded yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {recentFeed.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="flex items-start gap-2 text-left text-navy-900 hover:text-skybrand-600"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-skybrand-500" />
                    <span className="font-medium">{item.text}</span>
                  </button>
                  <span className="shrink-0 text-[11px] text-slate-400">{item.time}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="pt-1 text-right">
            <button
              type="button"
              onClick={() => scrollToSection('doctor-patients')}
              className="text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
            >
              View All Activity →
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Priority Banner matching Prototype 2 */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-skybrand-200/80 bg-gradient-to-r from-skybrand-100/70 via-white to-skybrand-50 px-6 py-4 shadow-card">
        <div className="flex items-center gap-4">
          <DoctorBannerIllustration />
          <div>
            <h3 className="text-base font-extrabold text-navy-900 sm:text-lg">Your Patients. Our Priority.</h3>
            <p className="text-xs text-slate-500">
              Access discharge records, review AI drafts, and approve recovery plans — all in one place.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            firstPatientId ? navigate(`/doctor/patients/${firstPatientId}`) : scrollToSection('doctor-patients')
          }
          className="ew-btn-primary rounded-full px-5"
        >
          Explore Patient Records
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Pending AI Draft Approvals Queue */}
      {data.pendingDraftPlans.length > 0 && (
        <div className="ew-card border-amber-200 bg-amber-50/40 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Sparkles className="h-4 w-4 text-amber-600" />
              AI-Extracted Recovery Plan Drafts Awaiting Your Approval ({data.pendingDraftPlans.length})
            </h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {data.pendingDraftPlans.map((draft) => (
              <div key={draft.id} className="rounded-xl border border-amber-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-navy-900 truncate">{draft.patient_name}</p>
                  <p className="text-xs text-slate-600 truncate">{draft.title}</p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {draft.prescriptions?.length || 0} draft medications extracted
                  </p>
                </div>
                <button
                  onClick={() => navigate(`/doctor/patients/${draft.patient_id}`)}
                  className="ew-btn-primary shrink-0 px-3 py-2 text-xs w-full sm:w-auto"
                >
                  Review &amp; Approve
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Assigned Patients Table */}
      <div id="doctor-patients" className="ew-card p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-navy-900">Your Assigned Patients</h2>
            <p className="text-xs text-slate-500">
              Strict care-team authorization: you only see patients explicitly assigned to your care.
            </p>
          </div>
        </div>

        {data.assignedPatients.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No patients assigned yet"
            description="Once a verified hospital links a discharging patient to you, they will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Hospital &amp; Role</th>
                  <th className="px-4 py-3">Plan Status</th>
                  <th className="px-4 py-3">Task Adherence</th>
                  <th className="px-4 py-3">Latest Check-In</th>
                  <th className="px-4 py-3 text-right">Workspace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.assignedPatients.map((p) => (
                  <tr key={p.patient_id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-navy-900">{p.full_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {p.blood_group ? `Blood ${p.blood_group}` : ''} {p.allergies?.length ? `• Allergies: ${p.allergies.join(', ')}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-800">{p.hospital_name}</p>
                      <p className="text-[11px] text-slate-500">{p.care_role}</p>
                    </td>
                    <td className="px-4 py-3">
                      {p.latest_plan ? (
                        <StatusBadge status={p.latest_plan.status} />
                      ) : (
                        <StatusBadge status="NOT_CREATED" />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className="h-full bg-tealcare-600 rounded-full"
                            style={{ width: `${p.adherence?.adherencePercent || 0}%` }}
                          />
                        </div>
                        <span className="font-semibold text-navy-900">{p.adherence?.adherencePercent || 0}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {p.latest_checkin ? (
                        <span>
                          Pain {p.latest_checkin.pain_level}/10 • Mood {p.latest_checkin.mood_rating}/5
                        </span>
                      ) : (
                        <span className="text-slate-400">No check-ins</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/doctor/patients/${p.patient_id}`}
                        className="ew-btn-secondary px-3 py-1.5 text-xs"
                      >
                        Open Case →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upcoming Appointments */}
      <div id="doctor-appointments" className="ew-card p-6">
        <h2 className="text-base font-bold text-navy-900 mb-3">Follow-Up Appointments</h2>
        {aptError && <BannerNotice variant="danger" className="mb-3">{aptError}</BannerNotice>}
        {data.appointments.length === 0 ? (
          <p className="text-xs text-slate-500">No scheduled follow-ups.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {data.appointments.map((apt) => (
              <div key={apt.id} className="rounded-xl border border-slate-200 p-4 text-xs flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-navy-900">{apt.patient_name}</span>
                    <StatusBadge status={apt.status} />
                  </div>
                  <p className="mt-1 font-medium text-slate-700">{apt.title}</p>
                  <p className="mt-1 text-slate-500">{new Date(apt.scheduled_at).toLocaleString()}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{apt.location_or_link}</p>
                </div>
                {apt.status === 'SCHEDULED' && (
                  <div className="flex items-center gap-2 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      disabled={aptBusyId === apt.id}
                      onClick={() => handleAppointmentStatus(apt.id, 'COMPLETED')}
                      className="ew-btn-teal px-2.5 py-1 text-[11px]"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      disabled={aptBusyId === apt.id}
                      onClick={() => handleAppointmentStatus(apt.id, 'CANCELLED')}
                      className="ew-btn-secondary px-2.5 py-1 text-[11px]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DoctorAffiliationsView({ data, reload }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleAccept = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.doctorAcceptInvite(token);
      setFeedback({ type: 'success', text: res.message });
      setToken('');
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

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleAccept} className="lg:col-span-5 ew-card p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <KeyRound className="h-4 w-4 text-navy-700" />
            Accept Hospital Affiliation Invitation
          </h2>
          <p className="text-xs text-slate-500">
            Doctors can belong to multiple verified hospitals. Enter the expiring invitation token issued by a verified
            hospital administrator.
          </p>
          <div>
            <label className="ew-label">Hospital Invitation Token</label>
            <input
              required
              className="ew-input font-mono uppercase"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="e.g. EVW-DOC-DEMO-7741"
            />
          </div>
          <button type="submit" disabled={busy} className="ew-btn-primary w-full">
            {busy ? 'Submitting...' : 'Accept Affiliation Invite'}
          </button>

          {(data.pendingInvitations || []).length > 0 && (
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <p className="text-xs font-semibold text-slate-600">Invitations addressed to your email</p>
              {data.pendingInvitations.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-navy-50/60 p-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-navy-900 break-words">{inv.hospital_name}</p>
                    <p className="text-slate-600 break-all">
                      {inv.department} • Token: <code className="font-mono font-bold">{inv.token}</code>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setToken(inv.token)}
                    className="ew-btn-secondary px-2.5 py-1 text-xs shrink-0"
                  >
                    Use Token
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="lg:col-span-7 ew-card p-6">
          <h2 className="text-base font-bold text-navy-900 mb-4">
            Your Hospital Affiliations ({data.affiliations.length})
          </h2>
          <div className="space-y-3">
            {data.affiliations.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="text-sm font-bold text-navy-900">{a.hospital_name}</p>
                  <p className="text-xs text-slate-500">
                    Department: {a.department} {a.hospital_city ? `• ${a.hospital_city}` : ''}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function DoctorPatientWorkspace({ onParentReload }) {
  const { patientId } = useParams();
  const { integrations } = useAuth();
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  // Discharge upload form
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [pastedText, setPastedText] = useState('');
  const [extractionNotice, setExtractionNotice] = useState(null);

  // Active plan editor state
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const selectedPlanIdRef = useRef(null);
  const [planDraft, setPlanDraft] = useState(null);
  const [approvalNotes, setApprovalNotes] = useState('Verified discharge medications, dietary rules, and warning signs.');

  // Appointment modal
  const [aptOpen, setAptOpen] = useState(false);
  const [aptForm, setAptForm] = useState({
    title: 'Post-Discharge Specialist Review',
    appointment_type: 'In-Person Follow-up',
    scheduled_at: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    location_or_link: '',
    preparation_notes: '',
  });

  // Document preview modal
  const [docPreview, setDocPreview] = useState(null);

  const loadDetail = useCallback(async () => {
    try {
      setError('');
      const res = await api.doctorPatientDetail(patientId);
      setDetail(res);
      const firstPlan = res.recoveryPlans?.[0] || null;
      if (firstPlan) {
        const match = res.recoveryPlans.find((p) => p.id === selectedPlanIdRef.current) || firstPlan;
        selectedPlanIdRef.current = match.id;
        setSelectedPlanId(match.id);
        setPlanDraft({
          ...match,
          dietary_text: (match.dietary_instructions || []).join('\n'),
          activity_text: (match.activity_restrictions || []).join('\n'),
          warnings_text: (match.warning_signs || []).join('\n'),
          prescriptions: (match.prescriptions || []).filter((r) => r.status !== 'DISCONTINUED'),
        });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const selectPlanForEdit = (plan) => {
    selectedPlanIdRef.current = plan.id;
    setSelectedPlanId(plan.id);
    setPlanDraft({
      ...plan,
      dietary_text: (plan.dietary_instructions || []).join('\n'),
      activity_text: (plan.activity_restrictions || []).join('\n'),
      warnings_text: (plan.warning_signs || []).join('\n'),
      prescriptions: (plan.prescriptions || []).filter((r) => r.status !== 'DISCONTINUED'),
    });
  };

  const handleUploadDischarge = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    setExtractionNotice(null);
    try {
      const fd = new FormData();
      fd.append('title', docTitle || docFile?.name || 'Discharge Summary');
      if (docFile) fd.append('file', docFile);
      if (pastedText.trim()) fd.append('pasted_text', pastedText.trim());
      const res = await api.doctorUploadDischarge(patientId, fd);
      setExtractionNotice(res.extractionMeta);
      setFeedback({
        type: 'success',
        text: 'Discharge document processed into an UNAPPROVED DRAFT. Review, edit, and click Approve before the patient can see it.',
      });
      setDocTitle('');
      setDocFile(null);
      setPastedText('');
      await loadDetail();
      if (res.draftPlan) selectPlanForEdit(res.draftPlan);
      onParentReload?.();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlanChanges = async () => {
    if (!planDraft) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.doctorUpdatePlan(planDraft.id, {
        title: planDraft.title,
        diagnosis_summary: planDraft.diagnosis_summary,
        recovery_duration_days: Number(planDraft.recovery_duration_days || 30),
        dietary_instructions: planDraft.dietary_text.split('\n').map((s) => s.trim()).filter(Boolean),
        activity_restrictions: planDraft.activity_text.split('\n').map((s) => s.trim()).filter(Boolean),
        warning_signs: planDraft.warnings_text.split('\n').map((s) => s.trim()).filter(Boolean),
        escalation_instructions: planDraft.escalation_instructions,
        prescriptions: planDraft.prescriptions,
        change_reason: 'Doctor revised recovery plan & medication schedule.',
      });
      setFeedback({ type: 'success', text: 'Plan changes saved and new version recorded in audit history.' });
      await loadDetail();
      onParentReload?.();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleApprovePlan = async () => {
    if (!planDraft) return;
    setBusy(true);
    setFeedback(null);
    try {
      // Save latest edits first, then approve
      await api.doctorUpdatePlan(planDraft.id, {
        title: planDraft.title,
        diagnosis_summary: planDraft.diagnosis_summary,
        recovery_duration_days: Number(planDraft.recovery_duration_days || 30),
        dietary_instructions: planDraft.dietary_text.split('\n').map((s) => s.trim()).filter(Boolean),
        activity_restrictions: planDraft.activity_text.split('\n').map((s) => s.trim()).filter(Boolean),
        warning_signs: planDraft.warnings_text.split('\n').map((s) => s.trim()).filter(Boolean),
        escalation_instructions: planDraft.escalation_instructions,
        prescriptions: planDraft.prescriptions,
        change_reason: 'Pre-approval physician review.',
      });
      const res = await api.doctorApprovePlan(planDraft.id, approvalNotes);
      setFeedback({ type: 'success', text: res.message });
      await loadDetail();
      onParentReload?.();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateApt = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.doctorCreateAppointment(patientId, aptForm);
      setAptOpen(false);
      setFeedback({ type: 'success', text: 'Follow-up appointment scheduled and patient notified.' });
      await loadDetail();
      onParentReload?.();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const openDocumentPreview = async (doc) => {
    try {
      const signed = await api.signedDocumentUrl(doc.id, 'medical');
      setDocPreview({ ...doc, ...signed });
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    }
  };

  if (loading) return <LoadingSpinner label="Loading authorized patient case..." />;
  if (error) {
    return (
      <div className="space-y-4">
        <Link to="/doctor" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Assigned Patients
        </Link>
        <BannerNotice variant="danger" title="Authorization Error">
          {error}
        </BannerNotice>
      </div>
    );
  }

  const bpChartData = (detail.measurements || [])
    .filter((m) => m.metric_type === 'BLOOD_PRESSURE')
    .map((m) => ({
      date: new Date(m.recorded_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      systolic: m.value_primary,
      diastolic: m.value_secondary,
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/doctor" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> All Assigned Patients
          </Link>
          <h2 className="mt-1 text-xl font-extrabold text-navy-900">{detail.patient.full_name}</h2>
          <p className="text-xs text-slate-500">
            {detail.hospital?.name} • {detail.patient.gender || 'Patient'} • Blood {detail.patient.blood_group || 'N/A'} •
            Allergies: {(detail.patient.allergies || []).join(', ') || 'None recorded'}
          </p>
        </div>
        <button onClick={() => setAptOpen(true)} className="ew-btn-secondary">
          <Calendar className="h-4 w-4" />
          Schedule Follow-Up
        </button>
      </div>

      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}
      {extractionNotice && (
        <BannerNotice variant="info" title={`AI Extraction Summary (${extractionNotice.aiProvider})`}>
          Method: <strong>{extractionNotice.method}</strong> • Chunks created for RAG: <strong>{extractionNotice.chunksCreated}</strong> (locked until you approve). {extractionNotice.notice}
        </BannerNotice>
      )}

      {/* Discharge Upload + AI Extraction Card */}
      <form onSubmit={handleUploadDischarge} className="ew-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <FileUp className="h-4 w-4 text-navy-700" />
              Upload Discharge Summary → AI Draft Extraction
            </h3>
            <p className="text-xs text-slate-500">
              Upload PDF (PDF.js), image scan (Tesseract.js OCR), or text. Extracted instructions remain an unapproved
              DRAFT until you review and approve them.
            </p>
          </div>
          {integrations?.mode === 'DEMO_MODE' && (
            <button
              type="button"
              onClick={() => {
                setDocTitle('Laparoscopic Cholecystectomy Discharge Summary');
                setPastedText(SAMPLE_DISCHARGE_TEXT);
              }}
              className="ew-btn-secondary px-3 py-1.5 text-xs"
            >
              Load Sample Discharge Note
            </button>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="ew-label">Document Title</label>
            <input
              className="ew-input"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. Post-Surgery Discharge Summary"
            />
          </div>
          <div>
            <label className="ew-label">Upload PDF / Image / TXT File</label>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
              onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-navy-50 file:px-3 py-2 file:text-xs file:font-semibold file:text-navy-800"
            />
          </div>
          <div className="md:col-span-2">
            <label className="ew-label">Or Paste Discharge Summary Text</label>
            <textarea
              rows={4}
              className="ew-input font-mono text-xs"
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste discharge summary text here if testing without uploading a PDF/image..."
            />
          </div>
        </div>
        <button type="submit" disabled={busy || (!docFile && !pastedText.trim())} className="ew-btn-primary">
          <Sparkles className="h-4 w-4" />
          {busy ? 'Extracting Structured Draft...' : 'Extract Structured Recovery Draft'}
        </button>
      </form>

      {/* Recovery Plan Draft Review, Versioned Editor & Approval Studio */}
      {planDraft && (
        <div className="ew-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-navy-900">Recovery Plan Review &amp; Approval Studio</h3>
                <StatusBadge status={planDraft.status} />
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-600">
                  v{planDraft.current_version}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Edit any AI-extracted field or medication dosage below before activating for {detail.patient.full_name}.
              </p>
            </div>
            {detail.recoveryPlans.length > 1 && (
              <select
                className="ew-input max-w-xs text-xs"
                value={selectedPlanId || ''}
                onChange={(e) => {
                  const found = detail.recoveryPlans.find((p) => p.id === e.target.value);
                  if (found) selectPlanForEdit(found);
                }}
              >
                {detail.recoveryPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.status}] {p.title} (v{p.current_version})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="ew-label">Plan Title</label>
              <input
                className="ew-input"
                value={planDraft.title}
                onChange={(e) => setPlanDraft({ ...planDraft, title: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Recovery Duration (Days)</label>
              <input
                type="number"
                className="ew-input"
                value={planDraft.recovery_duration_days}
                onChange={(e) => setPlanDraft({ ...planDraft, recovery_duration_days: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="ew-label">Diagnosis &amp; Recovery Summary</label>
              <textarea
                rows={2}
                className="ew-input"
                value={planDraft.diagnosis_summary}
                onChange={(e) => setPlanDraft({ ...planDraft, diagnosis_summary: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Dietary Instructions (One per line)</label>
              <textarea
                rows={3}
                className="ew-input text-xs"
                value={planDraft.dietary_text}
                onChange={(e) => setPlanDraft({ ...planDraft, dietary_text: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Activity Restrictions (One per line)</label>
              <textarea
                rows={3}
                className="ew-input text-xs"
                value={planDraft.activity_text}
                onChange={(e) => setPlanDraft({ ...planDraft, activity_text: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Doctor-Approved Warning Signs (One per line)</label>
              <textarea
                rows={3}
                className="ew-input text-xs"
                value={planDraft.warnings_text}
                onChange={(e) => setPlanDraft({ ...planDraft, warnings_text: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Escalation Instructions</label>
              <textarea
                rows={3}
                className="ew-input text-xs"
                value={planDraft.escalation_instructions || ''}
                onChange={(e) => setPlanDraft({ ...planDraft, escalation_instructions: e.target.value })}
              />
            </div>
          </div>

          {/* Editable Prescriptions Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="ew-label mb-0">Prescriptions &amp; Medicine Schedule (Doctor-Controlled)</label>
              <button
                type="button"
                onClick={() =>
                  setPlanDraft({
                    ...planDraft,
                    prescriptions: [
                      ...planDraft.prescriptions,
                      {
                        medicine_name: '',
                        dosage: '',
                        frequency: 'Once daily',
                        timing_slots: ['08:30 AM'],
                        food_relation: 'After food',
                        duration_days: 14,
                        instructions: '',
                      },
                    ],
                  })
                }
                className="ew-btn-secondary px-2.5 py-1 text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Add Medicine
              </button>
            </div>
            <div className="space-y-2">
              {planDraft.prescriptions.map((rx, idx) => (
                <div key={rx.id || idx} className="grid gap-2 sm:grid-cols-2 md:grid-cols-12 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                  <input
                    className="ew-input sm:col-span-2 md:col-span-3 text-xs py-1.5"
                    placeholder="Medicine Name"
                    value={rx.medicine_name}
                    onChange={(e) => {
                      const next = [...planDraft.prescriptions];
                      next[idx] = { ...rx, medicine_name: e.target.value };
                      setPlanDraft({ ...planDraft, prescriptions: next });
                    }}
                  />
                  <input
                    className="ew-input md:col-span-2 text-xs py-1.5"
                    placeholder="Dosage (e.g. 75 mg)"
                    value={rx.dosage}
                    onChange={(e) => {
                      const next = [...planDraft.prescriptions];
                      next[idx] = { ...rx, dosage: e.target.value };
                      setPlanDraft({ ...planDraft, prescriptions: next });
                    }}
                  />
                  <input
                    className="ew-input md:col-span-2 text-xs py-1.5"
                    placeholder="Frequency"
                    value={rx.frequency}
                    onChange={(e) => {
                      const next = [...planDraft.prescriptions];
                      next[idx] = { ...rx, frequency: e.target.value };
                      setPlanDraft({ ...planDraft, prescriptions: next });
                    }}
                  />
                  <input
                    className="ew-input md:col-span-2 text-xs py-1.5"
                    placeholder="Times (08:00 AM, 08:00 PM)"
                    value={(rx.timing_slots || []).join(', ')}
                    onChange={(e) => {
                      const next = [...planDraft.prescriptions];
                      next[idx] = {
                        ...rx,
                        timing_slots: e.target.value.split(',').map((t) => t.trim()).filter(Boolean),
                      };
                      setPlanDraft({ ...planDraft, prescriptions: next });
                    }}
                  />
                  <input
                    className="ew-input md:col-span-2 text-xs py-1.5"
                    placeholder="After food"
                    value={rx.food_relation || ''}
                    onChange={(e) => {
                      const next = [...planDraft.prescriptions];
                      next[idx] = { ...rx, food_relation: e.target.value };
                      setPlanDraft({ ...planDraft, prescriptions: next });
                    }}
                  />
                  <div className="sm:col-span-2 md:col-span-1 flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setPlanDraft({
                          ...planDraft,
                          prescriptions: planDraft.prescriptions.filter((_, i) => i !== idx),
                        })
                      }
                      className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Remove medicine"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Approval Gate Action Bar */}
          <div className="rounded-xl border border-tealcare-200 bg-tealcare-50/50 p-4 space-y-3">
            <div>
              <label className="ew-label">Clinical Approval / Version Audit Note</label>
              <input
                className="ew-input bg-white text-xs"
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy} onClick={handleSavePlanChanges} className="ew-btn-secondary">
                Save Revisions (New Version)
              </button>
              <button type="button" disabled={busy} onClick={handleApprovePlan} className="ew-btn-teal">
                <CheckCircle2 className="h-4 w-4" />
                {planDraft.status === 'ACTIVE'
                  ? 'Re-Approve & Keep Active'
                  : 'Approve & Activate Plan for Patient'}
              </button>
            </div>
          </div>

          {/* Version History */}
          {(planDraft.versions || []).length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="flex items-center gap-1.5 text-xs font-bold text-navy-900 mb-2">
                <History className="h-3.5 w-3.5 text-slate-500" />
                Plan Version History
              </p>
              <div className="space-y-1.5">
                {planDraft.versions.slice(0, 4).map((v) => (
                  <div key={v.id} className="flex flex-wrap justify-between gap-1 rounded bg-slate-50 px-3 py-1.5 text-[11px]">
                    <span>
                      <strong>v{v.version_number}</strong> — {v.change_reason}
                    </span>
                    <span className="text-slate-400">{new Date(v.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Patient Progress, Vitals, Caregiver Handover & Documents Monitoring */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Activity className="h-4 w-4 text-tealcare-600" />
              Patient Adherence &amp; Check-In Monitoring
            </h3>
            <span className="text-sm font-extrabold text-tealcare-700">
              {detail.adherence?.adherencePercent || 0}% Tasks Done
            </span>
          </div>
          <p className="text-[11px] text-slate-500">{detail.adherence?.disclaimer}</p>

          {bpChartData.length > 0 && (
            <div className="h-48 sm:h-52 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={bpChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="systolic" stroke="#102442" strokeWidth={2} name="Systolic" />
                  <Line type="monotone" dataKey="diastolic" stroke="#2f8f80" strokeWidth={2} name="Diastolic" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-600">Recent Daily Check-Ins</p>
            {(detail.checkins || []).slice(0, 4).map((c) => (
              <div key={c.id} className="rounded-lg bg-slate-50 p-3 text-xs">
                <div className="flex justify-between font-semibold text-navy-900">
                  <span>
                    Pain: {c.pain_level}/10 • Mood: {c.mood_rating}/5 • Energy: {c.energy_level}/5
                  </span>
                  <span className="text-[10px] text-slate-400">{c.checkin_date}</span>
                </div>
                {c.symptom_notes && <p className="mt-1 text-slate-600">{c.symptom_notes}</p>}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6 min-w-0">
          <div className="ew-card p-4 sm:p-6 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <FileText className="h-4 w-4 text-navy-700" />
              Uploaded Discharge Documents ({detail.documents.length})
            </h3>
            {detail.documents.map((doc) => (
              <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy-900 truncate">{doc.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {doc.extraction_method} • Patient visible: {doc.is_patient_visible ? 'Yes (Approved)' : 'No (Draft)'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={doc.status} />
                  <button
                    type="button"
                    onClick={() => openDocumentPreview(doc)}
                    className="ew-btn-secondary px-2.5 py-1 text-xs"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="ew-card p-6 space-y-3">
            <h3 className="text-sm font-bold text-navy-900">Caregiver Activity &amp; Handovers</h3>
            {detail.caregivers.length === 0 ? (
              <p className="text-xs text-slate-500">No family caregivers linked by patient yet.</p>
            ) : (
              <div className="space-y-2">
                {detail.caregivers.map((cg) => (
                  <div key={cg.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs flex justify-between">
                    <div>
                      <p className="font-semibold text-navy-900">{cg.caregiver_name}</p>
                      <p className="text-[11px] text-slate-500">{cg.relationship}</p>
                    </div>
                    <StatusBadge status={cg.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Appointment Modal */}
      <Modal open={aptOpen} onClose={() => setAptOpen(false)} title="Schedule Follow-Up Appointment">
        <form onSubmit={handleCreateApt} className="space-y-4">
          <div>
            <label className="ew-label">Appointment Title</label>
            <input
              required
              className="ew-input"
              value={aptForm.title}
              onChange={(e) => setAptForm({ ...aptForm, title: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="ew-label">Type</label>
              <select
                className="ew-input"
                value={aptForm.appointment_type}
                onChange={(e) => setAptForm({ ...aptForm, appointment_type: e.target.value })}
              >
                <option>In-Person Follow-up</option>
                <option>Tele-Consult Follow-up</option>
                <option>Wound / Dressing Review</option>
              </select>
            </div>
            <div>
              <label className="ew-label">Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                className="ew-input"
                value={aptForm.scheduled_at}
                onChange={(e) => setAptForm({ ...aptForm, scheduled_at: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="ew-label">Clinic Location or Video Link</label>
            <input
              className="ew-input"
              value={aptForm.location_or_link}
              onChange={(e) => setAptForm({ ...aptForm, location_or_link: e.target.value })}
              placeholder="OPD Wing / Room or Tele-Consult Link"
            />
          </div>
          <div>
            <label className="ew-label">Preparation Notes (Labs / Documents)</label>
            <textarea
              rows={2}
              className="ew-input"
              value={aptForm.preparation_notes}
              onChange={(e) => setAptForm({ ...aptForm, preparation_notes: e.target.value })}
            />
          </div>
          <button type="submit" disabled={busy} className="ew-btn-primary w-full">
            Confirm Appointment
          </button>
        </form>
      </Modal>

      {/* Private Document Viewer Modal */}
      <Modal
        open={Boolean(docPreview)}
        onClose={() => setDocPreview(null)}
        title={docPreview?.title || 'Document Preview'}
        subtitle={`Private Storage • File: ${docPreview?.fileName || docPreview?.file_name || ''}`}
      >
        <div className="space-y-3">
          {docPreview?.signedUrl && (
            <a
              href={docPreview.signedUrl}
              target="_blank"
              rel="noreferrer"
              className="ew-btn-secondary text-xs"
            >
              Open Expiring Signed File URL ({docPreview.expiresInSeconds}s TTL)
            </a>
          )}
          <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
            {docPreview?.extracted_text || docPreview?.inlineText || 'No extracted text.'}
          </pre>
        </div>
      </Modal>
    </div>
  );
}

export default function DoctorPortal() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setError('');
      const res = await api.doctorDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load physician dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <PortalLayout
      portalTitle="Doctor Portal"
      portalSubtitle={data?.doctor?.specialization || 'Clinical Discharge Review & Recovery Monitoring'}
      brandSubtitle="Recovery Coordination"
      trustMessage="Better Recovery. Together."
      navItems={[
        { to: '/doctor', label: 'Dashboard', icon: Users, end: true },
        { to: '/doctor/affiliations', label: 'Hospital Affiliations', icon: Building2 },
      ]}
    >
      {loading ? (
        <LoadingSpinner label="Loading physician dashboard..." />
      ) : error || !data ? (
        <div className="space-y-4">
          <BannerNotice variant="danger" title="Unable to Load Physician Dashboard">
            {error || 'No physician dashboard data returned from server.'}
          </BannerNotice>
          <button type="button" onClick={reload} className="ew-btn-secondary">
            Retry
          </button>
        </div>
      ) : (
        <Routes>
          <Route index element={<DoctorHomeView data={data} reload={reload} />} />
          <Route path="affiliations" element={<DoctorAffiliationsView data={data} reload={reload} />} />
          <Route path="patients/:patientId" element={<DoctorPatientWorkspace onParentReload={reload} />} />
        </Routes>
      )}
    </PortalLayout>
  );
}
