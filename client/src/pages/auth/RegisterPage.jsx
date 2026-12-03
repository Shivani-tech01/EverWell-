import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, Building2, ShieldAlert, MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { BannerNotice } from '../../components/common/UIPrimitives.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    preferred_language: 'en',
    hospital_name: '',
    hospital_registration_number: '',
    hfr_id: '',
    facility_type: 'Multi-Specialty Hospital',
    address_line: '',
    city: '',
    state: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [otpStep, setOtpStep] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpFeedback, setOtpFeedback] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register({ ...form, role: 'HOSPITAL_ADMIN' });
      const dispatch = user.otpDispatch || {};
      setOtpStep({
        hospitalName: form.hospital_name,
        maskedEmail: dispatch.maskedEmail || form.email,
        sent: Boolean(dispatch.sent),
        message: dispatch.message || '',
      });
      if (dispatch.sent) {
        setCooldown(Number(dispatch.resendCooldownSeconds || 60));
        setOtpFeedback({
          type: 'info',
          text: dispatch.message || 'A 6-digit verification code has been sent to your registered hospital email.',
        });
      } else {
        setOtpFeedback({
          type: 'warning',
          text:
            dispatch.message ||
            'Hospital account created, but email code could not be sent yet. Click "Resend Code" once email delivery is configured.',
        });
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyHospitalOtp = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setOtpFeedback(null);
    try {
      const res = await api.hospitalVerifyEmailOtp({ otp: otpCode.trim() });
      setOtpFeedback({ type: 'success', text: res.notice });
      setTimeout(() => navigate('/hospital', { replace: true }), 900);
    } catch (err) {
      setOtpFeedback({ type: 'danger', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendHospitalOtp = async () => {
    setSubmitting(true);
    setOtpFeedback(null);
    try {
      const res = await api.hospitalRequestEmailOtp({});
      setCooldown(Number(res.resendCooldownSeconds || 60));
      setOtpFeedback({ type: 'info', text: res.message });
    } catch (err) {
      if (err.payload?.retryAfterSeconds) {
        setCooldown(Number(err.payload.retryAfterSeconds));
      }
      setOtpFeedback({ type: 'danger', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  if (otpStep) {
    return (
      <div className="min-h-screen bg-surface py-10 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-lg ew-card p-7 sm:p-8 shadow-elevated space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-tealcare-50 text-tealcare-700">
              <MailCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-navy-900">Verify Hospital Email Address</h2>
              <p className="text-xs text-slate-500">
                {otpStep.hospitalName} • {otpStep.maskedEmail}
              </p>
            </div>
          </div>

          {otpFeedback && <BannerNotice variant={otpFeedback.type}>{otpFeedback.text}</BannerNotice>}

          <form onSubmit={handleVerifyHospitalOtp} className="space-y-4">
            <div>
              <label className="ew-label">6-Digit Email Verification Code</label>
              <input
                required
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                className="ew-input font-mono text-lg tracking-widest"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                The verification code expires in 5 minutes and can only be used once. Hospital status stays{' '}
                <strong>PENDING</strong> until manual Superadmin review.
              </p>
            </div>

            <button type="submit" disabled={submitting || otpCode.length !== 6} className="ew-btn-primary w-full py-3">
              {submitting ? 'Verifying...' : 'Verify Email & Continue to Hospital Portal'}
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
            <button
              type="button"
              disabled={submitting || cooldown > 0}
              onClick={handleResendHospitalOtp}
              className="ew-btn-secondary px-3 py-1.5 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Verification Code'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/hospital', { replace: true })}
              className="font-semibold text-slate-500 hover:text-navy-800"
            >
              Verify later in Hospital Portal →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl ew-card p-5 sm:p-8 shadow-elevated">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white shadow-skybtn">
            <HeartPulse className="h-5 w-5" />
          </div>
          <span className="text-lg font-extrabold text-navy-900">EVERWELL</span>
        </Link>

        <h2 className="mt-5 text-2xl font-bold text-navy-900">Register Your Hospital</h2>
        <p className="mt-1 text-sm text-slate-500">
          Public registration is strictly for hospitals. Verified hospitals undergo email OTP and Superadmin review
          before onboarding doctors and patients.
        </p>

        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-skybrand-200 bg-skybrand-50/60 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-skybrand-600 shadow-xs">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-navy-900">Hospital Administrator Account</p>
            <p className="text-xs text-slate-600">
              Doctors and Patients are registered by a verified hospital and receive an activation code.{' '}
              <Link to="/activate" className="font-semibold text-skybrand-700 hover:underline">
                Activate existing invitation →
              </Link>
            </p>
          </div>
        </div>

        {error && (
          <BannerNotice variant="danger" className="mt-4">
            {error}
          </BannerNotice>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="ew-label">Administrator Full Name</label>
              <input
                required
                className="ew-input"
                value={form.full_name}
                onChange={(e) => update('full_name', e.target.value)}
                placeholder="Hospital administrator name"
              />
            </div>
            <div>
              <label className="ew-label">Phone Number</label>
              <input
                className="ew-input"
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
                placeholder="+91-98XXXXXXXX"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="ew-label">Official Hospital Email</label>
              <input
                type="email"
                required
                className="ew-input"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="admin@hospital.org"
              />
            </div>
            <div>
              <label className="ew-label">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                className="ew-input"
                value={form.password}
                onChange={(e) => update('password', e.target.value)}
                placeholder="Create a strong password"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="sm:col-span-2">
              <label className="ew-label">Hospital / Facility Legal Name</label>
              <input
                required
                className="ew-input"
                value={form.hospital_name}
                onChange={(e) => update('hospital_name', e.target.value)}
                placeholder="e.g. Sahayadri Multispecialty Hospital"
              />
            </div>
            <div>
              <label className="ew-label sm:flex sm:min-h-[2rem] sm:items-end">Clinical Registration Number</label>
              <input
                required
                className="ew-input"
                value={form.hospital_registration_number}
                onChange={(e) => update('hospital_registration_number', e.target.value)}
                placeholder="State Clinical Establishment Reg No."
              />
            </div>
            <div>
              <label className="ew-label sm:flex sm:min-h-[2rem] sm:items-end">HFR ID (Optional)</label>
              <input
                className="ew-input"
                value={form.hfr_id}
                onChange={(e) => update('hfr_id', e.target.value)}
                placeholder="Health Facility Registry ID if available"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="ew-label">Address</label>
              <input
                required
                className="ew-input"
                value={form.address_line}
                onChange={(e) => update('address_line', e.target.value)}
                placeholder="Street / Healthcare Corridor"
              />
            </div>
            <div>
              <label className="ew-label">City</label>
              <input
                required
                className="ew-input"
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
                placeholder="City"
              />
            </div>
            <div>
              <label className="ew-label">State</label>
              <input
                required
                className="ew-input"
                value={form.state}
                onChange={(e) => update('state', e.target.value)}
                placeholder="State"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="ew-btn-primary w-full py-3">
            {submitting ? 'Submitting Hospital Application...' : 'Register Hospital'}
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500">
          <ShieldAlert className="h-4 w-4 shrink-0 text-slate-400" />
          Doctor, Patient, and Superadmin accounts cannot be created through public registration.
        </div>

        <p className="mt-5 text-center text-xs text-slate-600">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-navy-700 hover:underline">
            Sign in instead
          </Link>
        </p>
      </div>
    </div>
  );
}
