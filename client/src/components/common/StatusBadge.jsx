import React from 'react';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  ShieldAlert,
  FileEdit,
  PauseCircle,
} from 'lucide-react';

const STATUS_STYLES = {
  VERIFIED: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Verified' },
  ACTIVE: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Active' },
  APPROVED: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Approved' },
  COMPLETED: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Completed' },
  ACCEPTED: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2, label: 'Accepted' },
  PENDING: { cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Clock, label: 'Pending' },
  PENDING_CONFIRMATION: {
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
    label: 'Pending Confirmation',
  },
  UNDER_REVIEW: { cls: 'bg-skybrand-50 text-skybrand-700 border-skybrand-200', icon: Clock, label: 'Under Review' },
  DRAFT: { cls: 'bg-sky-50 text-sky-700 border-sky-200', icon: FileEdit, label: 'Draft — Doctor Review' },
  EXTRACTED: { cls: 'bg-sky-50 text-sky-700 border-sky-200', icon: FileEdit, label: 'Extracted Draft' },
  SCHEDULED: { cls: 'bg-skybrand-50 text-skybrand-700 border-skybrand-200', icon: Clock, label: 'Scheduled' },
  NEEDS_MORE_INFORMATION: {
    cls: 'bg-orange-50 text-orange-800 border-orange-200',
    icon: AlertTriangle,
    label: 'Needs More Info',
  },
  MISSED: { cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle, label: 'Missed' },
  REJECTED: { cls: 'bg-rose-50 text-rose-700 border-rose-200', icon: XCircle, label: 'Rejected' },
  REMOVED: { cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: XCircle, label: 'Removed' },
  SUSPENDED: { cls: 'bg-rose-100 text-rose-800 border-rose-300', icon: PauseCircle, label: 'Suspended' },
  DISCHARGED: { cls: 'bg-slate-100 text-slate-700 border-slate-200', icon: CheckCircle2, label: 'Discharged' },
  NOT_CREATED: { cls: 'bg-slate-100 text-slate-600 border-slate-200', icon: ShieldAlert, label: 'Not Created' },
};

export default function StatusBadge({ status, customLabel }) {
  const key = String(status || 'PENDING').toUpperCase();
  const cfg = STATUS_STYLES[key] || {
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Clock,
    label: key.replace(/_/g, ' '),
  };
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cfg.cls}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{customLabel || cfg.label}</span>
    </span>
  );
}
