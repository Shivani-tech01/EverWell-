import React, { useEffect, useState, useCallback } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import {
  HeartPulse,
  ClipboardList,
  Pill,
  Activity,
  Users,
  MessageSquareHeart,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  KeyRound,
  ArrowRightLeft,
  Send,
  FileText,
  Lock,
  Languages,
  UserPlus,
  Trash2,
  Bot,
  ArrowRight,
  Clock,
  Sparkles,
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
  { to: '/patient', label: 'Recovery Overview', icon: HeartPulse, end: true },
  { to: '/patient/plan', label: 'Plan, Meds & Docs', icon: Pill },
  { to: '/patient/health', label: 'Check-Ins & Vitals', icon: Activity },
  { to: '/patient/caregivers', label: 'Caregivers & Handover', icon: Users },
  { to: '/patient/assistant', label: 'AI Recovery Assistant', icon: MessageSquareHeart },
];

function DoctorAvatarIllustration() {
  return (
    <svg className="h-14 w-14 shrink-0 rounded-2xl bg-skybrand-100/70 p-1" viewBox="0 0 64 64" fill="none">
      <circle cx="32" cy="22" r="10" fill="#FDE68A" />
      <path d="M22 20C22 14 27 10 32 10C38 10 42 14 42 20C39 17 26 17 22 20Z" fill="#1E293B" />
      <path d="M14 58C14 42 22 34 32 34C42 34 50 42 50 58H14Z" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
      <path d="M26 36L32 46L38 36" stroke="#2589FF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function PatientOverviewView({ data, reload }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [routineSearch, setRoutineSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const plan = data.primaryPlan;
  const todaysTasks = data.todaysTasks || [];
  const pendingCount = todaysTasks.filter((t) => t.status === 'PENDING').length;
  const scheduledApts = (data.appointments || []).filter((a) => a.status === 'SCHEDULED');
  const nextApt = scheduledApts[0] || null;
  const adherencePct = data.adherence?.adherencePercent || 0;

  const filteredMeds = (data.activePrescriptions || []).filter(
    (rx) =>
      !routineSearch.trim() ||
      rx.medicine_name.toLowerCase().includes(routineSearch.toLowerCase()) ||
      (rx.frequency || '').toLowerCase().includes(routineSearch.toLowerCase())
  );

  const handleTaskStatus = async (taskId, status) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientUpdateTask(taskId, { status });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkCareTeam = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.patientAcceptInvite(inviteCode);
      setFeedback({ type: 'success', text: res.message });
      setInviteCode('');
      setInviteOpen(false);
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Greeting Header matching Prototype 3 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-skybrand-50 via-white to-skybrand-100/70 border border-skybrand-100 px-4 py-4 sm:px-6 sm:py-5 shadow-card">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Good morning, {user?.full_name?.split(' ')[0] || 'Patient'}!
          </h1>
          <p className="mt-1 text-sm text-slate-500">Here&apos;s your recovery overview</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={() => setInviteOpen(true)} className="ew-btn-secondary">
            <KeyRound className="h-4 w-4 text-skybrand-600" />
            Link Hospital / Doctor Code
          </button>
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <div>
              <p className="font-bold text-emerald-800 leading-none">
                {plan ? `On Track (${adherencePct}%)` : 'Awaiting Plan'}
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-700">
                {plan ? 'Keep going!' : 'Link care team code'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}

      {/* 4-Column Recovery Overview Strip matching Prototype 3 */}
      <div className="ew-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <ClipboardList className="h-4 w-4 text-skybrand-600" />
          <h2 className="text-sm font-bold text-navy-900">Your Recovery Overview</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-skybrand-100">
          <div className="sm:pr-4">
            <p className="text-[11px] font-medium text-slate-400">Recovery Plan</p>
            <p className="mt-1 text-sm font-bold text-navy-900 truncate">
              {plan ? plan.title : 'Not activated yet'}
            </p>
          </div>
          <div className="pt-3 sm:pt-0 sm:px-4">
            <p className="text-[11px] font-medium text-slate-400">Next Appointment</p>
            <p className="mt-1 text-sm font-bold text-navy-900">
              {nextApt ? new Date(nextApt.scheduled_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'None scheduled'}
            </p>
            {nextApt && <p className="text-[11px] text-slate-500">({nextApt.doctor_name})</p>}
          </div>
          <div className="pt-3 sm:pt-0 sm:px-4">
            <p className="text-[11px] font-medium text-slate-400">Pending Tasks</p>
            <p className={`mt-1 text-sm font-extrabold ${pendingCount > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {pendingCount} Tasks
            </p>
          </div>
          <div className="pt-3 sm:pt-0 sm:pl-4">
            <p className="text-[11px] font-medium text-slate-400">Approved By Doctor</p>
            <p className="mt-1 text-sm font-bold text-navy-900">
              {plan ? new Date(plan.updated_at || plan.created_at).toLocaleDateString() : '—'}
            </p>
            {plan && <p className="text-[11px] text-slate-500">By {plan.doctor_name}</p>}
          </div>
        </div>
      </div>

      {/* Doctor-Approved Warning Signs & Escalation Card */}
      {plan && (plan.warning_signs || []).length > 0 && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/75 p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-rose-950">
                  Doctor-Approved Warning Signs &amp; Escalation Instructions
                </h3>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200">
                  Approved by {plan.doctor_name}
                </span>
              </div>
              <ul className="list-disc pl-5 text-xs text-rose-900 space-y-1">
                {plan.warning_signs.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              {plan.escalation_instructions && (
                <p className="rounded-xl bg-white/90 px-3 py-2 text-xs font-medium text-rose-950 border border-rose-200">
                  <strong>Escalation:</strong> {plan.escalation_instructions}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Middle Grid matching Prototype 3: Daily Medication Routine + Today's Tasks & Upcoming Appointment */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: How your daily routine should be — Your daily medicine (Doctor-locked) */}
        <div className="lg:col-span-7 ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Pill className="h-4 w-4 text-skybrand-600" />
                How your daily routine should be
              </h3>
              <p className="text-xs text-slate-500">
                Your doctor-approved medication schedule (dosages are locked for clinical safety).
              </p>
            </div>
            <div className="flex w-full sm:w-auto items-center gap-2">
              <input
                type="search"
                className="ew-input py-1.5 px-3 text-xs flex-1 sm:w-40"
                placeholder="Search medicine..."
                value={routineSearch}
                onChange={(e) => setRoutineSearch(e.target.value)}
              />
              <button
                type="button"
                onClick={() => navigate('/patient/plan')}
                className="ew-btn-secondary px-3 py-1.5 text-xs shrink-0"
              >
                <Lock className="h-3 w-3 text-skybrand-600" />
                Full Plan
              </button>
            </div>
          </div>

          {filteredMeds.length === 0 ? (
            <EmptyState
              icon={Pill}
              title="No active prescribed medications"
              description="Doctor-approved medicines and timing bars will appear here once your physician activates your plan."
            />
          ) : (
            <div className="space-y-3">
              {filteredMeds.map((rx, idx) => (
                <div
                  key={rx.id}
                  className="rounded-2xl border border-skybrand-100 bg-skybrand-50/50 p-3.5 transition hover:bg-skybrand-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-navy-900">
                        {rx.medicine_name}{' '}
                        <span className="text-xs font-semibold text-skybrand-600">• {rx.dosage}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {rx.frequency} • {rx.food_relation || 'As directed'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(rx.timing_slots || ['Daily']).map((slot, sIdx) => (
                        <span
                          key={sIdx}
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            (idx + sIdx) % 2 === 0
                              ? 'bg-skybrand-500 text-white'
                              : 'bg-amber-400/90 text-navy-900'
                          }`}
                        >
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Today's Recovery Tasks + Upcoming Appointment */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          <div className="ew-card p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Today&apos;s Recovery Tasks
              </h3>
              <button
                type="button"
                onClick={() => navigate('/patient/caregivers')}
                className="text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
              >
                Handovers →
              </button>
            </div>

            {todaysTasks.length === 0 ? (
              <p className="text-xs text-slate-500">No tasks scheduled for today.</p>
            ) : (
              <div className="space-y-2.5">
                {todaysTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`rounded-2xl border p-3.5 transition ${
                      task.status === 'COMPLETED'
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : task.status === 'MISSED'
                          ? 'border-rose-200 bg-rose-50/50'
                          : 'border-skybrand-100 bg-white'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-skybrand-50 px-2 py-0.5 text-[10px] font-bold text-skybrand-700">
                            {task.scheduled_time}
                          </span>
                          <StatusBadge status={task.status} />
                        </div>
                        <p className="mt-1.5 text-xs font-bold text-navy-900 break-words">{task.title}</p>
                        <p className="text-[11px] text-slate-500">Assigned: {task.assigned_caregiver_name}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          disabled={busy || task.status === 'COMPLETED'}
                          onClick={() => handleTaskStatus(task.id, 'COMPLETED')}
                          className="ew-btn-primary px-3 py-1.5 text-[11px]"
                        >
                          Done
                        </button>
                        <button
                          disabled={busy || task.status === 'MISSED'}
                          onClick={() => handleTaskStatus(task.id, 'MISSED')}
                          className="ew-btn-secondary px-2.5 py-1.5 text-[11px]"
                        >
                          Missed
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Appointment Card matching Prototype 3 */}
          <div className="rounded-2xl border border-skybrand-200 bg-gradient-to-br from-skybrand-100/80 via-white to-skybrand-50 p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-skybrand-700">
                  <Calendar className="h-3.5 w-3.5" />
                  Upcoming Appointment
                </p>
                {nextApt ? (
                  <>
                    <p className="text-sm font-bold text-navy-900">{nextApt.title}</p>
                    <p className="text-xs text-slate-600">{new Date(nextApt.scheduled_at).toLocaleString()}</p>
                    <p className="text-[11px] text-slate-500">
                      {nextApt.doctor_name} • {nextApt.location_or_link}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-600">No upcoming follow-up scheduled yet.</p>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/patient/plan')}
                  className="mt-2 ew-btn-primary px-3.5 py-1.5 text-xs rounded-full"
                >
                  View Details →
                </button>
              </div>
              <DoctorAvatarIllustration />
            </div>
          </div>
        </div>
      </div>

      {/* Latest Doctor Instructions Card matching Prototype 3 */}
      <div className="ew-card p-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <FileText className="h-4 w-4 text-skybrand-600" />
            Latest Doctor Instructions
          </h3>
          <button
            type="button"
            onClick={() => navigate('/patient/plan')}
            className="text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
          >
            View All →
          </button>
        </div>
        {plan ? (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-skybrand-50/50 border border-skybrand-100 p-4">
            <DoctorAvatarIllustration />
            <div className="min-w-0 flex-1 space-y-1.5">
              <ul className="list-disc pl-5 text-xs text-navy-900 space-y-1">
                {[...(plan.dietary_instructions || []), ...(plan.activity_restrictions || [])]
                  .slice(0, 3)
                  .map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
              </ul>
              <p className="text-[11px] text-slate-500">
                — {plan.doctor_name} • {plan.hospital_name}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Instructions will appear here once your assigned doctor approves your discharge plan.
          </p>
        )}
      </div>

      {/* Bottom Quick Links Row matching Prototype 3 */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: FileText, label: 'My Documents & Plan', to: '/patient/plan' },
          { icon: Activity, label: 'Check-Ins & Vitals', to: '/patient/health' },
          { icon: Users, label: 'Caregiver Network', to: '/patient/caregivers' },
          { icon: MessageSquareHeart, label: 'Ask Everwell AI', to: '/patient/assistant' },
        ].map((ql) => {
          const Icon = ql.icon;
          return (
            <button
              key={ql.label}
              type="button"
              onClick={() => navigate(ql.to)}
              className="ew-card flex items-center gap-3 px-4 py-3.5 text-left transition hover:border-skybrand-300 hover:bg-skybrand-50/60"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-skybrand-50 text-skybrand-600">
                <Icon className="h-4 w-4" />
              </div>
              <span className="text-xs font-bold text-navy-900">{ql.label}</span>
            </button>
          );
        })}
      </div>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Accept Hospital / Doctor Discharge Code"
        subtitle="Enter the secure code provided by your verified hospital to link your recovery care team."
      >
        <form onSubmit={handleLinkCareTeam} className="space-y-4">
          <div>
            <label className="ew-label">Invitation Code</label>
            <input
              required
              className="ew-input font-mono uppercase"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="e.g. EVW-PAT-2026"
            />
          </div>
          <button type="submit" disabled={busy} className="ew-btn-primary w-full">
            {busy ? 'Linking Care Team...' : 'Link Care Team'}
          </button>
        </form>
      </Modal>
    </div>
  );
}

function PatientPlanMedsView({ data }) {
  const plan = data.primaryPlan;
  const [docModal, setDocModal] = useState(null);

  const openApprovedDoc = async (doc) => {
    try {
      const signed = await api.signedDocumentUrl(doc.id, 'medical');
      setDocModal({ ...doc, ...signed });
    } catch {
      setDocModal(doc);
    }
  };

  if (!plan) {
    return (
      <EmptyState
        icon={Pill}
        title="Awaiting Doctor-Approved Recovery Plan"
        description="Your doctor must review and explicitly approve your discharge instructions before they appear here."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="ew-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-navy-900">{plan.title}</h2>
            <p className="text-xs text-slate-500">
              Approved by {plan.doctor_name} ({plan.hospital_name}) • Version {plan.current_version}
            </p>
          </div>
          <StatusBadge status={plan.status} />
        </div>
        <p className="text-sm leading-relaxed text-slate-700">{plan.diagnosis_summary}</p>

        {/* Recovery Timeline */}
        {(plan.timeline_milestones || []).length > 0 && (
          <div className="grid gap-3 sm:grid-cols-3 pt-2">
            {plan.timeline_milestones.map((m, idx) => (
              <div key={idx} className="rounded-xl border border-navy-100 bg-navy-50/40 p-4">
                <p className="text-xs font-bold uppercase text-tealcare-700">{m.day_range}</p>
                <p className="mt-1 text-xs text-navy-900">{m.focus}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prescribed Medications (Strictly Read-Only for Patients) */}
      <div className="ew-card p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-navy-900">Doctor-Approved Medication Schedule</h3>
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
            <Lock className="h-3 w-3" /> Dosages locked — contact doctor for changes
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Medicine</th>
                <th className="px-4 py-2.5">Dosage</th>
                <th className="px-4 py-2.5">Frequency &amp; Timings</th>
                <th className="px-4 py-2.5">Food Relation</th>
                <th className="px-4 py-2.5">Instructions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.activePrescriptions || []).map((rx) => (
                <tr key={rx.id}>
                  <td className="px-4 py-3 font-bold text-navy-900">{rx.medicine_name}</td>
                  <td className="px-4 py-3 font-semibold text-tealcare-700">{rx.dosage}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{rx.frequency}</p>
                    <p className="text-[11px] text-slate-500">{(rx.timing_slots || []).join(' • ')}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{rx.food_relation}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs">{rx.instructions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Diet & Activity Restrictions */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="ew-card p-6">
          <h3 className="text-base font-bold text-navy-900 mb-3">Dietary Instructions</h3>
          <ul className="list-disc pl-5 space-y-2 text-xs leading-relaxed text-slate-700">
            {(plan.dietary_instructions || []).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <div className="ew-card p-6">
          <h3 className="text-base font-bold text-navy-900 mb-3">Activity Restrictions &amp; Mobility</h3>
          <ul className="list-disc pl-5 space-y-2 text-xs leading-relaxed text-slate-700">
            {(plan.activity_restrictions || []).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Approved Discharge Summaries */}
      <div className="ew-card p-6 space-y-3">
        <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
          <FileText className="h-4 w-4 text-navy-700" />
          Doctor-Approved Discharge Summaries ({data.approvedDocuments.length})
        </h3>
        {data.approvedDocuments.map((doc) => (
          <div key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3.5 text-xs">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-navy-900 break-words">{doc.title}</p>
              <p className="text-[11px] text-slate-500 break-all">
                File: {doc.file_name} • Approved on {new Date(doc.created_at).toLocaleDateString()}
              </p>
            </div>
            <button onClick={() => openApprovedDoc(doc)} className="ew-btn-secondary px-3 py-1.5 text-xs shrink-0">
              View Summary
            </button>
          </div>
        ))}
      </div>

      <Modal open={Boolean(docModal)} onClose={() => setDocModal(null)} title={docModal?.title || 'Discharge Summary'}>
        <div className="space-y-3">
          {docModal?.signedUrl && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-navy-50 px-3 py-2 text-xs">
              <span className="font-medium text-navy-900">Original Approved Discharge Document</span>
              <a
                href={docModal.signedUrl}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-tealcare-700 underline"
              >
                Download / Open File →
              </a>
            </div>
          )}
          <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
            {docModal?.extracted_text || docModal?.inlineText || 'Document text preview.'}
          </pre>
        </div>
      </Modal>
    </div>
  );
}

function PatientHealthCheckinsView({ data, reload }) {
  const [checkin, setCheckin] = useState({ mood_rating: 4, pain_level: 2, energy_level: 4, symptom_notes: '' });
  const [metric, setMetric] = useState({
    metric_type: 'BLOOD_PRESSURE',
    value_primary: '124',
    value_secondary: '78',
    unit: 'mmHg',
    notes: '',
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const unitDefaults = {
    BLOOD_PRESSURE: 'mmHg',
    BLOOD_GLUCOSE: 'mg/dL',
    TEMPERATURE: '°F',
    SPO2: '%',
    HEART_RATE: 'bpm',
    WEIGHT: 'kg',
  };

  const handleCheckin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientCreateCheckin({
        mood_rating: Number(checkin.mood_rating),
        pain_level: Number(checkin.pain_level),
        energy_level: Number(checkin.energy_level),
        symptom_notes: checkin.symptom_notes,
      });
      setCheckin({ mood_rating: 4, pain_level: 2, energy_level: 4, symptom_notes: '' });
      setFeedback({ type: 'success', text: 'Daily well-being check-in recorded and shared with your assigned doctor.' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleMeasurement = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientCreateMeasurement({
        metric_type: metric.metric_type,
        value_primary: Number(metric.value_primary),
        value_secondary: metric.metric_type === 'BLOOD_PRESSURE' && metric.value_secondary ? Number(metric.value_secondary) : null,
        unit: metric.unit,
        notes: metric.notes,
      });
      setFeedback({ type: 'success', text: 'Health measurement logged.' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const chartSeries = (data.measurements || []).map((m) => ({
    date: new Date(m.recorded_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    primary: m.value_primary,
    secondary: m.value_secondary,
    type: m.metric_type,
  }));

  return (
    <div className="space-y-6">
      {feedback && <BannerNotice variant={feedback.type}>{feedback.text}</BannerNotice>}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={handleCheckin} className="ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <h3 className="text-base font-bold text-navy-900">Daily Well-Being Check-In</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="ew-label">Mood (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                className="ew-input"
                value={checkin.mood_rating}
                onChange={(e) => setCheckin({ ...checkin, mood_rating: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Pain (0–10)</label>
              <input
                type="number"
                min={0}
                max={10}
                className="ew-input"
                value={checkin.pain_level}
                onChange={(e) => setCheckin({ ...checkin, pain_level: e.target.value })}
              />
            </div>
            <div>
              <label className="ew-label">Energy (1–5)</label>
              <input
                type="number"
                min={1}
                max={5}
                className="ew-input"
                value={checkin.energy_level}
                onChange={(e) => setCheckin({ ...checkin, energy_level: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="ew-label">Optional Symptom Notes</label>
            <textarea
              rows={2}
              className="ew-input"
              value={checkin.symptom_notes}
              onChange={(e) => setCheckin({ ...checkin, symptom_notes: e.target.value })}
              placeholder="How are you feeling today? Note sleep, appetite, or wound comfort..."
            />
          </div>
          <button type="submit" disabled={busy} className="ew-btn-primary">
            Save Daily Check-In
          </button>
        </form>

        <form onSubmit={handleMeasurement} className="ew-card p-4 sm:p-6 space-y-4 min-w-0">
          <h3 className="text-base font-bold text-navy-900">Log Health Measurement</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="ew-label">Measurement Type</label>
              <select
                className="ew-input"
                value={metric.metric_type}
                onChange={(e) =>
                  setMetric({
                    ...metric,
                    metric_type: e.target.value,
                    unit: unitDefaults[e.target.value] || '',
                  })
                }
              >
                <option value="BLOOD_PRESSURE">Blood Pressure</option>
                <option value="BLOOD_GLUCOSE">Blood Glucose</option>
                <option value="SPO2">SpO2 Oxygen</option>
                <option value="HEART_RATE">Heart Rate</option>
                <option value="TEMPERATURE">Temperature</option>
                <option value="WEIGHT">Weight</option>
              </select>
            </div>
            <div>
              <label className="ew-label">Unit</label>
              <input className="ew-input bg-slate-50" value={metric.unit} readOnly />
            </div>
            <div>
              <label className="ew-label">
                {metric.metric_type === 'BLOOD_PRESSURE' ? 'Systolic' : 'Reading Value'}
              </label>
              <input
                type="number"
                step="0.1"
                required
                className="ew-input"
                value={metric.value_primary}
                onChange={(e) => setMetric({ ...metric, value_primary: e.target.value })}
              />
            </div>
            {metric.metric_type === 'BLOOD_PRESSURE' && (
              <div>
                <label className="ew-label">Diastolic</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  className="ew-input"
                  value={metric.value_secondary}
                  onChange={(e) => setMetric({ ...metric, value_secondary: e.target.value })}
                />
              </div>
            )}
          </div>
          <button type="submit" disabled={busy} className="ew-btn-teal">
            Record Measurement
          </button>
        </form>
      </div>

      {/* Historical Trends Chart */}
      <div className="ew-card p-4 sm:p-6 space-y-4 min-w-0">
        <h3 className="text-base font-bold text-navy-900">Historical Health Trends</h3>
        {chartSeries.length === 0 ? (
          <p className="text-xs text-slate-500">Log your first measurement above to visualize trends.</p>
        ) : (
          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="primary" stroke="#102442" strokeWidth={2.5} name="Primary Reading" />
                <Line type="monotone" dataKey="secondary" stroke="#2f8f80" strokeWidth={2} name="Diastolic (BP)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent Check-in History */}
      <div className="ew-card p-6">
        <h3 className="text-base font-bold text-navy-900 mb-3">Check-In History</h3>
        <div className="space-y-2">
          {(data.checkins || []).map((c) => (
            <div key={c.id} className="rounded-lg bg-slate-50 p-3 text-xs">
              <div className="flex justify-between font-semibold text-navy-900">
                <span>
                  Mood {c.mood_rating}/5 • Pain {c.pain_level}/10 • Energy {c.energy_level}/5
                </span>
                <span className="text-slate-400">{c.checkin_date}</span>
              </div>
              {c.symptom_notes && <p className="mt-1 text-slate-600">{c.symptom_notes}</p>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PatientCaregiversView({ data, reload }) {
  const [form, setForm] = useState({ caregiver_name: '', caregiver_email: '', caregiver_phone: '', relationship: '' });
  const [handoverTask, setHandoverTask] = useState(null);
  const [targetCgId, setTargetCgId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleAddCaregiver = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientAddCaregiver(form);
      setForm({ caregiver_name: '', caregiver_email: '', caregiver_phone: '', relationship: '' });
      setFeedback({ type: 'success', text: 'Authorized family caregiver added to your recovery network.' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (id) => {
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientRemoveCaregiver(id);
      setFeedback({ type: 'info', text: 'Caregiver access revoked.' });
      await reload();
    } catch (err) {
      setFeedback({ type: 'danger', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleHandover = async (e) => {
    e.preventDefault();
    if (!handoverTask || !targetCgId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await api.patientHandoverTask(handoverTask.id, { target_caregiver_id: targetCgId, reason });
      setHandoverTask(null);
      setReason('');
      setFeedback({ type: 'success', text: 'Task handed over and logged in caregiver handover history.' });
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
        <form onSubmit={handleAddCaregiver} className="lg:col-span-5 ew-card p-6 space-y-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <UserPlus className="h-4 w-4 text-navy-700" />
            Invite Family Caregiver
          </h3>
          <div>
            <label className="ew-label">Caregiver Full Name</label>
            <input
              required
              className="ew-input"
              value={form.caregiver_name}
              onChange={(e) => setForm({ ...form, caregiver_name: e.target.value })}
              placeholder="e.g. Priya Verma"
            />
          </div>
          <div>
            <label className="ew-label">Email</label>
            <input
              type="email"
              required
              className="ew-input"
              value={form.caregiver_email}
              onChange={(e) => setForm({ ...form, caregiver_email: e.target.value })}
              placeholder="family@example.com"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="ew-label">Phone</label>
              <input
                className="ew-input"
                value={form.caregiver_phone}
                onChange={(e) => setForm({ ...form, caregiver_phone: e.target.value })}
                placeholder="+91-98XXXXXXXX"
              />
            </div>
            <div>
              <label className="ew-label">Relationship</label>
              <input
                required
                className="ew-input"
                value={form.relationship}
                onChange={(e) => setForm({ ...form, relationship: e.target.value })}
                placeholder="Daughter / Spouse / Son"
              />
            </div>
          </div>
          <button type="submit" disabled={busy} className="ew-btn-primary w-full">
            Authorize Caregiver
          </button>
        </form>

        <div className="lg:col-span-7 ew-card p-6 space-y-3">
          <h3 className="text-base font-bold text-navy-900">
            Authorized Caregivers ({data.caregivers.length})
          </h3>
          {data.caregivers.length === 0 ? (
            <p className="text-xs text-slate-500">Add family members to coordinate medication reminders and handovers.</p>
          ) : (
            data.caregivers.map((cg) => (
              <div key={cg.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-navy-900 break-words">{cg.caregiver_name}</p>
                  <p className="text-slate-600 break-words">
                    {cg.relationship} • {cg.caregiver_email}
                  </p>
                  <p className="font-mono text-[10px] text-slate-400">Invite Code: {cg.invite_code}</p>
                </div>
                <button
                  onClick={() => handleRemove(cg.id)}
                  disabled={busy}
                  className="shrink-0 rounded p-1.5 text-rose-600 hover:bg-rose-50"
                  title="Revoke caregiver"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Caregiver Task Handover Board */}
      <div className="ew-card p-6 space-y-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
            <ArrowRightLeft className="h-4 w-4 text-tealcare-600" />
            Caregiver Task Coordination &amp; Handover History
          </h3>
          <p className="text-xs text-slate-500">
            Reassign any recovery task between authorized family caregivers with a recorded handover trail.
          </p>
        </div>

        <div className="space-y-3">
          {(data.todaysTasks || []).map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-navy-900">
                    {t.scheduled_time} — {t.title}
                  </span>
                  <p className="text-slate-500">Currently assigned: {t.assigned_caregiver_name}</p>
                </div>
                <button
                  disabled={data.caregivers.length === 0}
                  onClick={() => {
                    setHandoverTask(t);
                    setTargetCgId(data.caregivers[0]?.id || '');
                  }}
                  className="ew-btn-secondary px-3 py-1.5 text-xs"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Handover Task
                </button>
              </div>
              {(t.handover_history || []).length > 0 && (
                <div className="rounded-lg bg-slate-50 p-2.5 space-y-1">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Handover History</p>
                  {t.handover_history.map((h, i) => (
                    <p key={i} className="text-[11px] text-slate-600">
                      {h.from_caregiver} → <strong>{h.to_caregiver}</strong> ({h.reason}) •{' '}
                      <span className="text-slate-400">{new Date(h.timestamp).toLocaleString()}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(handoverTask)}
        onClose={() => setHandoverTask(null)}
        title="Caregiver Task Handover"
        subtitle={handoverTask?.title}
      >
        <form onSubmit={handleHandover} className="space-y-4">
          <div>
            <label className="ew-label">Reassign To Authorized Caregiver</label>
            <select className="ew-input" value={targetCgId} onChange={(e) => setTargetCgId(e.target.value)}>
              {data.caregivers.map((cg) => (
                <option key={cg.id} value={cg.id}>
                  {cg.caregiver_name} ({cg.relationship})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="ew-label">Handover Note / Reason</label>
            <input
              required
              className="ew-input"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Evening shift handoff while primary caregiver is at work"
            />
          </div>
          <button type="submit" disabled={busy} className="ew-btn-teal w-full">
            Confirm Task Handover
          </button>
        </form>
      </Modal>
    </div>
  );
}

function PatientAssistantView() {
  const { user } = useAuth();
  const [language, setLanguage] = useState(user?.preferred_language === 'hi' ? 'hi' : 'en');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text:
        user?.preferred_language === 'hi'
          ? 'नमस्ते! मैं आपका Everwell रिकवरी सहायक हूँ। मैं केवल आपके डॉक्टर द्वारा अनुमोदित डिस्चार्ज सारांश और रिकवरी प्लान से जुड़े सवालों के स्रोत-आधारित उत्तर देता हूँ।'
          : 'Hello! I am your Everwell Recovery Assistant. Ask me anything about your doctor-approved discharge summary, medicines, diet, activity restrictions, or follow-up visits. I always cite your approved documents and never diagnose or prescribe.',
      sources: [],
    },
  ]);

  const starterPrompts =
    language === 'hi'
      ? [
          'मुझे खाने (khana) और नमक के बारे में क्या ध्यान रखना है?',
          'मेरी दवाइयाँ (dawai) कब और कैसे लेनी हैं?',
          'किन चेतावनी संकेतों (warning signs) पर तुरंत अस्पताल जाना चाहिए?',
        ]
      : [
          'What dietary instructions did my doctor approve?',
          'What activity restrictions should I follow this week?',
          'Which warning signs mean I should seek emergency care?',
        ];

  const askQuestion = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');
    setBusy(true);
    try {
      const res = await api.patientAskAi({ question: trimmed, language });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          sources: res.sources || [],
          aiProvider: res.aiProvider,
          aiNotice: res.aiNotice,
          safetyGuardTriggered: res.safetyGuardTriggered,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${err.message}`, sources: [] },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <BannerNotice variant="info" title="Source-Linked Recovery Assistant (Non-Diagnostic)">
        Answers are grounded strictly in your doctor-approved discharge summaries. This assistant never diagnoses new
        symptoms or modifies medication dosages.
      </BannerNotice>

      <div className="ew-card overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-skybrand-100 px-5 py-3.5 bg-skybrand-50/60">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-skybrand-600" />
            <span className="text-sm font-bold text-navy-900">Everwell Recovery Chat</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-skybrand-200 bg-white p-1 text-xs">
            <Languages className="ml-1.5 h-3.5 w-3.5 text-skybrand-500" />
            <button
              onClick={() => setLanguage('en')}
              className={`rounded-lg px-2.5 py-1 font-semibold ${
                language === 'en' ? 'bg-skybrand-500 text-white' : 'text-slate-600 hover:bg-skybrand-50'
              }`}
            >
              English
            </button>
            <button
              onClick={() => setLanguage('hi')}
              className={`rounded-lg px-2.5 py-1 font-semibold ${
                language === 'hi' ? 'bg-skybrand-500 text-white' : 'text-slate-600 hover:bg-skybrand-50'
              }`}
            >
              हिन्दी (Hindi)
            </button>
          </div>
        </div>

        <div className="h-[55vh] min-h-[300px] max-h-[440px] overflow-y-auto p-4 sm:p-5 space-y-4 bg-white">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-skybrand-500 to-skybrand-600 text-white shadow-skybtn'
                    : m.safetyGuardTriggered
                      ? 'border border-amber-300 bg-amber-50 text-amber-950'
                      : 'border border-skybrand-100 bg-skybrand-50/60 text-slate-800'
                }`}
              >
                <p className="whitespace-pre-line">{m.text}</p>

                {m.sources && m.sources.length > 0 && (
                  <div className="mt-3 border-t border-slate-200/80 pt-2.5 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-tealcare-700">
                      Source References (Doctor-Approved)
                    </p>
                    {m.sources.map((src, sIdx) => (
                      <div key={sIdx} className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-[11px]">
                        <p className="font-semibold text-navy-900">
                          {src.documentTitle} — {src.sectionTitle} (Page {src.pageNumber})
                        </p>
                        <p className="mt-0.5 text-slate-500">{src.excerpt}</p>
                      </div>
                    ))}
                  </div>
                )}

                {m.aiNotice && (
                  <p className="mt-2 text-[10px] italic text-slate-400">{m.aiNotice}</p>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="text-xs text-slate-400">Searching your approved discharge records...</p>}
        </div>

        {/* Quick Starter Chips */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 flex flex-wrap gap-2">
          {starterPrompts.map((p) => (
            <button
              key={p}
              type="button"
              disabled={busy}
              onClick={() => askQuestion(p)}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-navy-800 hover:border-navy-300 hover:bg-navy-50"
            >
              {p}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="flex items-center gap-2 border-t border-slate-200 bg-white p-3.5"
        >
          <input
            className="ew-input flex-1 min-w-0"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'अपने अनुमोदित रिकवरी प्लान के बारे में पूछें...'
                : 'Ask about your approved medications, diet, activity, or follow-up...'
            }
          />
          <button type="submit" disabled={busy || !question.trim()} className="ew-btn-primary shrink-0">
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}

export default function PatientPortal() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setError('');
      const res = await api.patientDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load recovery dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const pendingTasksCount = (data?.todaysTasks || []).filter((t) => t.status === 'PENDING').length;

  const navItems = NAV_ITEMS.map((item) =>
    item.to === '/patient' && pendingTasksCount > 0 ? { ...item, badge: pendingTasksCount } : item
  );

  const aiSidebarCard = (
    <button
      type="button"
      onClick={() => navigate('/patient/assistant')}
      className="flex w-full items-center gap-3 rounded-2xl border border-skybrand-200 bg-gradient-to-r from-skybrand-50 to-white px-3.5 py-2.5 text-left shadow-xs transition hover:border-skybrand-400"
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white">
        <Bot className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs font-bold text-navy-900">Ask Everwell AI</p>
        <p className="text-[10px] text-skybrand-600 font-semibold">EN / HI Recovery Chat →</p>
      </div>
    </button>
  );

  return (
    <PortalLayout
      portalTitle="Patient Portal"
      portalSubtitle="Doctor-Approved Home Recovery Plan, Caregivers & AI Guidance"
      brandSubtitle="Recovery Coordination"
      trustMessage="Your health data is secure & private."
      sidebarWidget={aiSidebarCard}
      navItems={navItems}
    >
      {loading ? (
        <LoadingSpinner label="Loading your recovery dashboard..." />
      ) : error || !data ? (
        <div className="space-y-4">
          <BannerNotice variant="danger" title="Unable to Load Patient Dashboard">
            {error || 'No patient data returned from server.'}
          </BannerNotice>
          <button type="button" onClick={reload} className="ew-btn-secondary">
            Retry
          </button>
        </div>
      ) : (
        <Routes>
          <Route index element={<PatientOverviewView data={data} reload={reload} />} />
          <Route path="plan" element={<PatientPlanMedsView data={data} />} />
          <Route path="health" element={<PatientHealthCheckinsView data={data} reload={reload} />} />
          <Route path="caregivers" element={<PatientCaregiversView data={data} reload={reload} />} />
          <Route path="assistant" element={<PatientAssistantView />} />
        </Routes>
      )}
    </PortalLayout>
  );
}
