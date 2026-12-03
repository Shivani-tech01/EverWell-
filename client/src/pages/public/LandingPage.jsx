import React from 'react';
import { Link } from 'react-router-dom';
import {
  HeartPulse,
  ShieldCheck,
  FileText,
  Stethoscope,
  Building2,
  UserCheck,
  ArrowRight,
  CheckCircle2,
  Pill,
  Calendar,
  BarChart3,
  Heart,
  Users,
  Lock,
  Sparkles,
} from 'lucide-react';
import { useAuth, getHomePathForRole } from '../../context/AuthContext.jsx';

export default function LandingPage() {
  const { user, integrations, integrationState } = useAuth();

  const statusPillConfig = {
    LOADING: {
      cls: 'border-slate-200 bg-slate-50 text-slate-600',
      label: 'Checking Backend Status...',
    },
    DEMO_MODE: {
      cls: 'border-skybrand-200 bg-skybrand-50 text-skybrand-700',
      label: 'Demo Ready Mode',
    },
    LIVE_SUPABASE: {
      cls: integrations?.database?.configured
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-amber-200 bg-amber-50 text-amber-800',
      label: integrations?.database?.configured
        ? 'Live Supabase Connected'
        : 'Live Mode (Database Pending)',
    },
    BACKEND_UNAVAILABLE: {
      cls: 'border-amber-200 bg-amber-50 text-amber-800',
      label: 'Backend Connection Unavailable',
    },
  }[integrationState] || {
    cls: 'border-amber-200 bg-amber-50 text-amber-800',
    label: 'Backend Connection Unavailable',
  };

  return (
    <div className="min-h-screen bg-white text-slate-700">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-skybrand-100/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-skybrand-400 to-skybrand-600 text-white shadow-skybtn">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-lg font-extrabold tracking-tight text-navy-900 leading-none">Everwell</span>
              <span className="text-[11px] font-medium text-slate-400">Recover. Together.</span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-skybrand-600 transition">
              How It Works
            </a>
            <a href="#portals" className="hover:text-skybrand-600 transition">
              Features
            </a>
            <a href="#portals" className="hover:text-skybrand-600 transition">
              For Patients
            </a>
            <a href="#portals" className="hover:text-skybrand-600 transition">
              For Caregivers
            </a>
            <a href="#about" className="hover:text-skybrand-600 transition">
              About Us
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <Link to={getHomePathForRole(user.role)} className="ew-btn-primary rounded-full px-3.5 py-2 text-xs sm:px-5 sm:text-sm">
                Open My Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="ew-btn-secondary rounded-full px-3.5 py-2 text-xs sm:px-5 sm:text-sm">
                  Login
                </Link>
                <Link to="/register" className="ew-btn-primary rounded-full px-3.5 py-2 text-xs sm:px-5 sm:text-sm">
                  Get Started
                  <ArrowRight className="hidden sm:inline h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section — Sky Blue & White Flowing Wave */}
      <section className="relative overflow-hidden bg-gradient-to-br from-skybrand-100/75 via-white to-skybrand-100/80 border-b border-skybrand-100">
        {/* Soft wave decorative SVG backdrop */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-60"
          preserveAspectRatio="none"
          viewBox="0 0 1440 680"
          fill="none"
        >
          <path
            d="M0 440C240 360 440 520 740 420C1040 320 1240 180 1440 240V680H0V440Z"
            fill="url(#skyWave1)"
          />
          <path
            d="M0 180C280 80 560 220 880 130C1140 55 1300 40 1440 110V0H0V180Z"
            fill="url(#skyWave2)"
          />
          <defs>
            <linearGradient id="skyWave1" x1="0" y1="240" x2="1440" y2="680" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DBEAFE" stopOpacity="0.45" />
              <stop offset="1" stopColor="#BFDBFE" stopOpacity="0.25" />
            </linearGradient>
            <linearGradient id="skyWave2" x1="0" y1="0" x2="1440" y2="200" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E0F2FE" stopOpacity="0.5" />
              <stop offset="1" stopColor="#DBEAFE" stopOpacity="0.2" />
            </linearGradient>
          </defs>
        </svg>

        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-skybrand-200 bg-white/90 px-4 py-1.5 text-xs font-semibold text-skybrand-700 shadow-xs">
                <span>Your Journey to Recovery, Simplified</span>
                <Sparkles className="h-3.5 w-3.5 text-skybrand-500" />
              </div>

              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-navy-900 sm:text-5xl lg:text-[3.35rem] leading-[1.12]">
                Every small step is a step towards{' '}
                <span className="text-skybrand-500">healing.</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                From hospital discharge to everyday recovery, Everwell helps patients, family caregivers, treating
                doctors, and verified hospitals stay aligned on every step.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link to={user ? getHomePathForRole(user.role) : '/register'} className="ew-btn-primary rounded-full px-7 py-3.5 text-base">
                  Begin Your Journey
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#how-it-works" className="ew-btn-secondary rounded-full px-6 py-3.5 text-base shadow-xs">
                  See How It Works
                </a>
              </div>

              <div className="mt-10 flex flex-wrap items-center gap-6 text-xs font-semibold text-slate-600">
                <span className="inline-flex items-center gap-2">
                  <Lock className="h-4 w-4 text-skybrand-600" />
                  Secure &amp; Private
                </span>
                <span className="inline-flex items-center gap-2">
                  <Heart className="h-4 w-4 text-skybrand-600" />
                  Patient-Centered
                </span>
                <span className="inline-flex items-center gap-2">
                  <Users className="h-4 w-4 text-skybrand-600" />
                  Family Focused
                </span>
              </div>
            </div>

            {/* Right Sky-Blue Glassmorphic Medical Cross + Floating Cards */}
            <div className="lg:col-span-6 relative flex items-center justify-center py-4 sm:py-8">
              <div className="relative h-[300px] sm:h-[340px] w-full max-w-[460px] flex items-center justify-center">
                {/* Glow */}
                <div className="absolute h-52 w-52 sm:h-64 sm:w-64 rounded-full bg-skybrand-300/35 blur-3xl" />

                {/* Orbital Ring + Glassmorphic Sky Cross */}
                <div className="relative flex h-44 w-44 sm:h-56 sm:w-56 items-center justify-center">
                  <div className="absolute inset-0 -rotate-12 scale-x-110 sm:scale-x-125 rounded-full border-4 border-skybrand-300/50" />
                  <div className="relative flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center rounded-[28px] sm:rounded-[36px] border border-white/80 bg-gradient-to-br from-skybrand-200/80 via-white/90 to-skybrand-300/80 shadow-elevated backdrop-blur-md">
                    <svg className="h-22 w-22 sm:h-28 sm:w-28 text-skybrand-500" viewBox="0 0 120 120" fill="none">
                      <rect x="44" y="12" width="32" height="96" rx="14" fill="currentColor" fillOpacity="0.22" />
                      <rect x="12" y="44" width="96" height="32" rx="14" fill="currentColor" fillOpacity="0.22" />
                      <path
                        d="M22 60H40L48 42L58 78L68 50L75 60H98"
                        stroke="#FFFFFF"
                        strokeWidth="5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Floating Card 1: Medication Schedule */}
                <div className="ew-card absolute left-0 top-2 sm:left-4 sm:top-4 px-3 py-2.5 sm:px-4 sm:py-3 shadow-elevated backdrop-blur-md bg-white/95">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-skybrand-50 text-skybrand-600">
                      <Pill className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[11px] sm:text-xs font-bold text-navy-900 leading-tight">Medication Schedule</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" /> On Track
                      </p>
                    </div>
                  </div>
                </div>

                {/* Floating Card 2: Follow-up Appointment */}
                <div className="ew-card absolute right-0 top-1/2 -translate-y-1/2 px-3 py-2.5 sm:px-4 sm:py-3 shadow-elevated backdrop-blur-md bg-white/95">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-skybrand-50 text-skybrand-600">
                      <Calendar className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[11px] sm:text-xs font-bold text-navy-900 leading-tight">Follow-up Review</p>
                      <p className="mt-0.5 text-[10px] sm:text-[11px] font-semibold text-skybrand-600">Doctor Verified</p>
                    </div>
                  </div>
                </div>

                {/* Floating Card 3: Recovery Progress */}
                <div className="ew-card absolute bottom-1 left-2 sm:bottom-3 sm:left-10 px-3 py-2.5 sm:px-4 sm:py-3 shadow-elevated backdrop-blur-md bg-white/95 w-44 sm:w-52">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-skybrand-50 text-skybrand-600">
                      <BarChart3 className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-xs font-bold text-navy-900">
                        <span>Adherence</span>
                        <span className="text-skybrand-600">78%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded-full bg-skybrand-100 overflow-hidden">
                        <div className="h-full w-[78%] rounded-full bg-gradient-to-r from-skybrand-400 to-skybrand-600" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-skybrand-600">Clinician-in-the-Loop Safety</p>
            <h2 className="mt-2 text-2xl font-extrabold text-navy-900 sm:text-3xl">
              End-to-End Discharge Recovery Workflow
            </h2>
          </div>
          <span className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${statusPillConfig.cls}`}>
            {statusPillConfig.label}
          </span>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: '01',
              title: 'Hospital & Email Verification',
              desc: 'Hospitals verify email ownership via one-time OTP, upload registration files, and await Superadmin approval.',
            },
            {
              step: '02',
              title: 'OCR & AI Draft Extraction',
              desc: 'Assigned doctors upload discharge PDFs or scans; AI parses draft medicines, diet, and warning signs.',
            },
            {
              step: '03',
              title: 'Mandatory Doctor Approval',
              desc: 'Doctors edit, version, and approve every instruction before the recovery plan activates for the patient.',
            },
            {
              step: '04',
              title: 'Guided Home Recovery',
              desc: 'Patients track daily tasks, log vitals, coordinate family caregivers, and query source-linked AI.',
            },
          ].map((item) => (
            <div key={item.step} className="ew-card-soft p-6 transition hover:shadow-elevated">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-skybrand-500 to-skybrand-600 text-xs font-bold text-white shadow-skybtn">
                {item.step}
              </span>
              <h3 className="mt-4 text-sm font-bold text-navy-900">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Four Connected Portals */}
      <section id="portals" className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-skybrand-600">Four Connected Portals</p>
          <h2 className="mt-2 text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Purpose-built workspaces with strict clinical boundaries
          </h2>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: UserCheck,
              title: 'Patient Portal',
              desc: 'Daily medication & activity tasks, doctor-approved warning signs, vitals trends, family caregiver handovers, and source-linked English/Hindi AI Q&A.',
            },
            {
              icon: Stethoscope,
              title: 'Doctor Portal',
              desc: 'Assigned patient monitoring, discharge PDF/OCR upload, AI draft review & versioned approval, prescription schedules, and hospital affiliations.',
            },
            {
              icon: Building2,
              title: 'Hospital Portal',
              desc: 'Facility registration & email OTP verification, expiring doctor invitation tokens, affiliation approval, and patient discharge codes.',
            },
            {
              icon: ShieldCheck,
              title: 'Superadmin Portal',
              desc: 'Manual hospital verification queue, OCR text inspection, doctor directory oversight, and full platform audit logs.',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="ew-card p-6 flex flex-col justify-between transition hover:shadow-elevated">
                <div>
                  <div className="inline-flex rounded-2xl bg-skybrand-50 p-3 text-skybrand-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-navy-900">{card.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">{card.desc}</p>
                </div>
                <Link
                  to="/login"
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-skybrand-600 hover:text-skybrand-700"
                >
                  Explore portal <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Clinical Responsibility Footer Banner */}
        <div id="about" className="mt-12 rounded-2xl border border-skybrand-200 bg-skybrand-50/70 p-5 text-xs leading-relaxed text-slate-600">
          <div className="flex items-start gap-3">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-skybrand-600" />
            <p>
              <strong className="text-navy-900">Important Platform Scope:</strong> Everwell is a hospital-to-home
              recovery coordination platform—not a diagnostic tool, hospital ERP, or autonomous prescription generator.
              Every recovery plan requires explicit doctor approval prior to patient activation.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
