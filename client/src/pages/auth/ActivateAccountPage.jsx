import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';
import { BannerNotice } from '../../components/common/UIPrimitives.jsx';

export default function ActivateAccountPage() {
  const { activateAccount } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await activateAccount({
        email: email.trim(),
        activation_code: activationCode.trim(),
        password,
      });
      navigate(getHomePathForRole(res.user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Account activation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-lg ew-card p-5 sm:p-8 shadow-elevated space-y-5">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white shadow-skybtn">
            <HeartPulse className="h-5 w-5" />
          </div>
          <span className="text-lg font-extrabold text-navy-900">EVERWELL</span>
        </Link>

        <div>
          <h2 className="text-2xl font-bold text-navy-900">Activate Your Account</h2>
          <p className="mt-1 text-sm text-slate-500">
            Enter the email registered by your verified hospital, your activation code (<code className="font-mono">EVW-DOC-...</code> or <code className="font-mono">EVW-PAT-...</code>), and choose your own password.
          </p>
        </div>

        {error && <BannerNotice variant="danger">{error}</BannerNotice>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="ew-label">Registered Email Address</label>
            <input
              type="email"
              required
              className="ew-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>

          <div>
            <label className="ew-label">Hospital Activation Code</label>
            <input
              required
              className="ew-input font-mono uppercase"
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value)}
              placeholder="EVW-DOC-XXXXXXXX or EVW-PAT-XXXXXXXX"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="ew-label sm:flex sm:min-h-[2.25rem] sm:items-end">
                Choose Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                className="ew-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create your password"
              />
            </div>
            <div>
              <label className="ew-label sm:flex sm:min-h-[2.25rem] sm:items-end">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                className="ew-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
              />
            </div>
          </div>

          <button type="submit" disabled={submitting} className="ew-btn-primary w-full py-3">
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Activating...' : 'Activate & Set Password'}
          </button>
        </form>

        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 shrink-0 text-skybrand-600" />
          Activation codes expire automatically and can only be used once to activate your assigned role.
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-t border-slate-100 pt-4">
          <Link to="/login" className="font-semibold text-navy-700 hover:underline">
            ← Back to Sign In
          </Link>
          <Link to="/register" className="font-semibold text-navy-700 hover:underline">
            Register a Hospital →
          </Link>
        </div>
      </div>
    </div>
  );
}
