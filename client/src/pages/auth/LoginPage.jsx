import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, ArrowRight, ShieldCheck, KeyRound, Sparkles, Building2, AlertTriangle, RefreshCw } from 'lucide-react';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';
import { api } from '../../services/api.js';
import { BannerNotice } from '../../components/common/UIPrimitives.jsx';

export default function LoginPage() {
  const { login, adminLogin, integrations, integrationState, integrationsLoading, integrationsError, reloadHealth } =
    useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [error, setError] = useState('');
  const [adminError, setAdminError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoModeConfirmed, setDemoModeConfirmed] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');
  const [superadminNote, setSuperadminNote] = useState('');
  const [demoAdminAvailable, setDemoAdminAvailable] = useState(false);

  const loadDemoAccounts = React.useCallback(async () => {
    setDemoLoading(true);
    setDemoError('');
    try {
      const res = await api.demoAccounts();
      const confirmed = res?.demoMode === true;
      setDemoModeConfirmed(confirmed);
      if (confirmed) {
        setDemoAccounts(res.accounts || []);
        setSuperadminNote(res.superadminNote || '');
        setDemoAdminAvailable(Boolean(res.demoAdminAvailable));
      } else {
        setDemoAccounts([]);
        setSuperadminNote('');
        setDemoAdminAvailable(false);
        setDemoError('Backend did not confirm demoMode: true.');
      }
    } catch (err) {
      setDemoModeConfirmed(false);
      setDemoAccounts([]);
      setSuperadminNote('');
      setDemoAdminAvailable(false);
      setDemoError(err?.message || 'Unable to load demo accounts from backend.');
    } finally {
      setDemoLoading(false);
    }
  }, []);

  useEffect(() => {
    if (integrationState !== 'DEMO_MODE') {
      setDemoModeConfirmed(false);
      setDemoAccounts([]);
      setSuperadminNote('');
      setDemoAdminAvailable(false);
      setDemoError('');
      setDemoLoading(false);
      return;
    }

    loadDemoAccounts();
  }, [integrationState, loadDemoAccounts]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login(demoEmail, 'EverwellDemo@2026');
      navigate(getHomePathForRole(user.role), { replace: true });
    } catch (err) {
      setError(err.message || 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    setAdminError('');
    setSubmitting(true);
    try {
      const adminUser = await adminLogin(adminPassword);
      navigate(getHomePathForRole(adminUser.role), { replace: true });
    } catch (err) {
      setAdminError(err.message || 'Admin login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const showAdminPasswordLogin =
    (integrationState === 'DEMO_MODE' &&
      !demoLoading &&
      demoModeConfirmed &&
      Boolean(demoAdminAvailable || integrations?.adminLoginAvailable)) ||
    (integrationState === 'LIVE_SUPABASE' && Boolean(integrations?.adminLoginAvailable));

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-center py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl grid gap-6 lg:gap-8 lg:grid-cols-12 items-start">
        {/* Left Login Form */}
        <div className="lg:col-span-6 ew-card p-5 sm:p-8 shadow-elevated">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white shadow-skybtn">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold text-navy-900">EVERWELL</span>
              <p className="text-[11px] text-slate-500">From Hospital Discharge to Confident Recovery</p>
            </div>
          </Link>

          <h2 className="mt-6 text-2xl font-bold text-navy-900">Sign in to your portal</h2>
          <p className="mt-1 text-sm text-slate-500">
            Shared authentication with strict server-side role routing.
          </p>

          {error && (
            <BannerNotice variant="danger" className="mt-4">
              {error}
            </BannerNotice>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="ew-label">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@hospital.org"
                className="ew-input"
              />
            </div>

            <div>
              <label className="ew-label">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="ew-input"
              />
            </div>

            <button type="submit" disabled={submitting} className="ew-btn-primary w-full py-3">
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5 space-y-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Onboarding a hospital facility?</span>
              <Link to="/register" className="font-semibold text-navy-700 hover:text-navy-900">
                Register Hospital →
              </Link>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>Invited Doctor or Patient?</span>
              <Link to="/activate" className="font-semibold text-skybrand-700 hover:text-skybrand-800">
                Activate Account →
              </Link>
            </div>
          </div>
        </div>

        {/* Right Info / Demo Accounts Panel */}
        <div className="lg:col-span-6 space-y-4">
          {integrationState === 'DEMO_MODE' && demoLoading && (
            <div className="ew-card p-6 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-tealcare-700">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Loading Demo Accounts
              </div>
              <p className="text-xs text-slate-500">Fetching fictional portal accounts from the backend...</p>
            </div>
          )}

          {integrationState === 'DEMO_MODE' && !demoLoading && demoError && (
            <div className="ew-card border-amber-200 bg-amber-50/40 p-6 space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                <AlertTriangle className="h-4 w-4" />
                Demo Accounts Unavailable
              </div>
              <p className="text-xs text-amber-950">{demoError}</p>
              <button type="button" onClick={loadDemoAccounts} className="ew-btn-secondary text-xs">
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Demo Accounts
              </button>
            </div>
          )}

          {integrationState === 'DEMO_MODE' && !demoLoading && demoModeConfirmed && demoAccounts.length > 0 && (
            <div className="ew-card p-6">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tealcare-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Development Demo Access
                </div>
                <h3 className="mt-1 text-base font-bold text-navy-900">
                  Test Portals Instantly (Fictional Data)
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Select a fictional account below to explore its role-based portal in Demo Mode.
                </p>
              </div>

              <div className="mt-4 space-y-2">
                {demoAccounts.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDemoLogin(acc.email)}
                      className="flex w-full items-center justify-between rounded-xl border border-skybrand-100 bg-skybrand-50/40 px-3.5 py-2.5 text-left transition hover:border-skybrand-300 hover:bg-skybrand-50"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-skybrand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {acc.role.replace(/_/g, ' ')}
                          </span>
                          <span className="truncate text-xs font-semibold text-navy-900">{acc.label}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{acc.email}</p>
                      </div>
                      <KeyRound className="h-4 w-4 shrink-0 text-skybrand-600" />
                    </button>
                ))}
              </div>
              {superadminNote && (
                <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  <strong className="font-semibold text-navy-900">Superadmin Portal:</strong> {superadminNote}
                </p>
              )}
            </div>
          )}

          {showAdminPasswordLogin && (
            <div className="ew-card p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-skybrand-700">
                  <Building2 className="h-3.5 w-3.5" />
                  Superadmin / Admin
                </div>
                <span className="rounded-md bg-skybrand-50 px-2 py-0.5 text-[10px] font-bold text-skybrand-700">
                  {integrationState === 'DEMO_MODE' ? 'Platform Admin (Demo)' : 'Password-Only Access'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Password-only login to the EVERWELL Admin Dashboard. Enter the server-configured Superadmin password.
              </p>
              {adminError && <BannerNotice variant="danger">{adminError}</BannerNotice>}
              <form onSubmit={handleAdminSubmit} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter Admin password"
                  className="ew-input flex-1"
                />
                <button type="submit" disabled={submitting} className="ew-btn-secondary shrink-0 px-4 py-2">
                  Login
                </button>
              </form>
            </div>
          )}

          {integrationState === 'LOADING' && (
            <div className="ew-card p-6 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-skybrand-700">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Checking Backend Status
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                Verifying EVERWELL API connectivity and runtime environment mode...
              </p>
            </div>
          )}

          {integrationState === 'LIVE_SUPABASE' && (
            <div className="ew-card p-6 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tealcare-700">
                <ShieldCheck className="h-4 w-4" />
                Live Clinical Environment
              </div>
              <h3 className="text-base font-bold text-navy-900">Verified Role-Based Access</h3>
              <p className="text-xs leading-relaxed text-slate-600">
                Sign in with your registered email and password. New hospitals verify email ownership via a one-time
                code sent to their registered email inbox before undergoing manual Superadmin verification.
              </p>
            </div>
          )}

          {integrationState === 'BACKEND_UNAVAILABLE' && (
            <div className="ew-card border-amber-200 bg-amber-50/40 p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800">
                  <AlertTriangle className="h-4 w-4" />
                  Backend Service Unavailable
                </div>
                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                  BACKEND_UNAVAILABLE
                </span>
              </div>
              <p className="text-xs leading-relaxed text-amber-950">
                Unable to reach the EVERWELL API health endpoint to verify environment mode. Sign-in and registration
                requests may fail until the backend service is reachable.
              </p>
              {integrationsError && (
                <p className="rounded-lg border border-amber-200 bg-white/80 px-3 py-2 font-mono text-[11px] text-amber-900 break-words">
                  {integrationsError}
                </p>
              )}
              <button
                type="button"
                disabled={integrationsLoading}
                onClick={reloadHealth}
                className="ew-btn-secondary text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${integrationsLoading ? 'animate-spin' : ''}`} />
                Retry Connection
              </button>
            </div>
          )}

          <BannerNotice
            variant={integrationState === 'BACKEND_UNAVAILABLE' ? 'warning' : 'info'}
            title="Security & Integration Transparency"
          >
            {integrationState === 'LOADING' && 'Checking backend integration status...'}
            {integrationState === 'DEMO_MODE' &&
              `Running in Demo Mode (${integrations?.database?.provider}). AI Status: ${integrations?.ai?.note}`}
            {integrationState === 'LIVE_SUPABASE' &&
              (integrations?.database?.configured
                ? 'Connected to live Supabase PostgreSQL & Auth.'
                : 'Running in Live Mode, but Supabase database configuration is incomplete.')}
            {integrationState === 'BACKEND_UNAVAILABLE' &&
              'Backend API is currently unreachable — unable to verify Demo Mode or live Supabase connectivity.'}
          </BannerNotice>
        </div>
      </div>
    </div>
  );
}
