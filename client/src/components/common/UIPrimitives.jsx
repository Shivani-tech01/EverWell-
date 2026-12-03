import React from 'react';
import { Info, AlertTriangle, CheckCircle2, ShieldAlert, X } from 'lucide-react';

export function StatCard({ label, value, helper, icon: Icon, tone = 'navy', badge = null }) {
  const tones = {
    navy: 'bg-skybrand-100 text-skybrand-600',
    teal: 'bg-sky-100 text-sky-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    slate: 'bg-slate-100 text-slate-600',
  };

  return (
    <div className="ew-card p-5 transition hover:shadow-elevated">
      <div className="flex items-center gap-4">
        {Icon && (
          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tones[tone] || tones.navy}`}>
            <Icon className="h-6 w-6" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-2xl font-extrabold text-navy-900 leading-none">{value}</p>
            {badge}
          </div>
          <p className="mt-1.5 text-xs font-semibold text-slate-500 truncate">{label}</p>
          {helper && <p className="mt-0.5 text-[11px] text-slate-400 truncate">{helper}</p>}
        </div>
      </div>
    </div>
  );
}

export function BannerNotice({ variant = 'info', title, children, className = '' }) {
  const styles = {
    info: { wrap: 'bg-skybrand-50 border-skybrand-200 text-navy-900', icon: Info },
    success: { wrap: 'bg-emerald-50 border-emerald-200 text-emerald-900', icon: CheckCircle2 },
    warning: { wrap: 'bg-amber-50 border-amber-200 text-amber-950', icon: AlertTriangle },
    danger: { wrap: 'bg-rose-50 border-rose-200 text-rose-950', icon: ShieldAlert },
  };
  const cfg = styles[variant] || styles.info;
  const Icon = cfg.icon;

  return (
    <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm ${cfg.wrap} ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-900/40 p-3 sm:p-4 backdrop-blur-sm">
      <div className={`ew-card w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden shadow-elevated`}>
        <div className="flex items-start justify-between gap-3 border-b border-skybrand-100 bg-skybrand-50/40 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <h3 className="text-base sm:text-lg font-bold text-navy-900 break-words">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 break-words">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-xl p-1.5 text-slate-400 hover:bg-skybrand-100 hover:text-navy-800"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading Everwell data...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
      <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-skybrand-100 border-t-skybrand-500" />
      <p className="mt-3 text-sm font-medium text-navy-800">{label}</p>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="ew-card flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="rounded-2xl bg-skybrand-50 p-3.5 text-skybrand-600">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h4 className="mt-3 text-base font-bold text-navy-900">{title}</h4>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
