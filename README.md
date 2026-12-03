# EVERWELL — AI-Powered Hospital-to-Home Recovery Platform

> **From Hospital Discharge to Confident Recovery.**

Everwell is a connected, full-stack healthcare recovery coordination platform that converts complex hospital discharge summaries into simple, **doctor-approved**, trackable home recovery plans across four dedicated role-based portals: **Patients**, **Doctors**, **Hospitals**, and **Superadmin**.

---

## Core Clinical Safety Principles

- **Recovery Coordination Only**: Everwell is *not* a hospital ERP, diagnostic tool, or autonomous prescription generator.
- **Mandatory Doctor Approval Gate**: AI-extracted discharge summaries always start as an unapproved **DRAFT**. Patients never see unapproved plans, prescriptions, or RAG chunks until their assigned doctor explicitly reviews, edits, and approves them.
- **Honest Verification Boundaries**: Contact OTP confirms channel control only (not legal registration). OCR extracts text only (not document authenticity). No automated government verification is claimed without an authorized integration.
- **Non-Clinical Adherence Metric**: Recovery task adherence displays percentage of scheduled activities completed—never presented as a clinical recovery score.
- **Source-Linked, Guardrailed AI Assistant**: Answers in English and Hindi strictly from the patient's doctor-approved discharge chunks, displays document + section + page references, refuses to diagnose or adjust dosages, and acknowledges when information is unavailable.

---

## Architecture & Project Structure

```text
Everwell/
├── client/                  # React 18, Vite, Tailwind CSS, React Router, Lucide, Recharts
│   └── src/
│       ├── components/      # Reusable UI primitives, status badges, modals, banners
│       ├── context/         # AuthContext + live integration health state
│       ├── layouts/         # Shared responsive PortalLayout with mobile drawer & notifications
│       ├── pages/
│       │   ├── public/      # LandingPage
│       │   ├── auth/        # LoginPage (with Demo Switcher), RegisterPage
│       │   ├── patient/     # PatientPortal (Overview, Plan/Meds/Docs, Check-Ins/Vitals, Caregivers, AI Chat)
│       │   ├── doctor/      # DoctorPortal (Patients/Drafts, Affiliations, Patient Clinical Workspace)
│       │   ├── hospital/    # HospitalPortal (Verification Progress, Staff Invites, Discharge Codes)
│       │   └── superadmin/  # SuperadminPortal (Hospital Review Queue, OCR, Decisions, Audit Logs)
│       ├── routes/          # Strict ProtectedRoute enforcing server-derived roles
│       └── services/        # Centralized REST API client
├── server/                  # Node.js, Express, Zod, Helmet, Rate Limit, Multer, JWT, Supabase JS
│   └── src/
│       ├── config/          # env.js, supabase.js + transparent integration health check
│       ├── controllers/     # Modular controllers per portal + shared private documents
│       ├── middleware/      # Server-side RBAC auth, verified-hospital gate, upload validation
│       ├── routes/          # Express route modules
│       ├── services/        # Persisted Demo Store, Audit Logger, Private Signed-URL Storage
│       ├── tests/           # End-to-end API workflow & RBAC smoke test suite
│       └── validators/      # Zod schemas (explicitly blocking public SUPERADMIN signup)
├── ai-service/              # Isolated AI & Document Processing Layer
│   ├── document_processing/ # pdfExtractor.js (PDF.js), ocrExtractor.js (Tesseract.js), chunker.js
│   ├── extraction/          # structuredExtractor.js (Ollama / OpenAI-compatible / Demo heuristic)
│   ├── rag/                 # embeddings.js, ragPipeline.js (English & Hindi source-linked RAG)
│   └── prompts/             # Clinical extraction & non-diagnostic RAG prompts
├── database/                # schema.sql (22 tables + RLS policies), seed.sql, README.md
├── docs/                    # Security, privacy, and Indian regulatory readiness notes
├── .env.example             # Environment variable template
└── package.json             # Root workspace scripts
```

---

## Quick Start (Local Development — Demo Mode)

When `SUPABASE_URL` is not configured (or `DEMO_MODE=true`), Everwell runs seamlessly in **Demo Mode** with realistic fictional data persisted to `server/data/demo-store.json`. All unconfigured integrations (Supabase, Ollama, Government HFR) are transparently disclosed in `/api/health` and the UI.

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment (Optional for Demo Mode)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 3. Run Backend & Frontend Together
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000/api/health`

### 4. Run Automated End-to-End Workflow & RBAC Smoke Tests
```bash
npm run test:api
```

---

## Development Demo Accounts (Fictional Data Only)

Shared password for all demo accounts: `EverwellDemo@2026`

| Role | Email | Highlighted Demo State |
| :--- | :--- | :--- |
| **Superadmin** | `superadmin@everwell.demo` | Review *Narmada Care Hospital* (`UNDER_REVIEW` with OCR doc) & audit logs |
| **Hospital (Verified)** | `admin@sahayadri.demo` | Invite doctors, confirm affiliations, issue patient discharge codes |
| **Hospital (Under Review)** | `admin@narmadacare.demo` | Test verification gate, OTP confirmation, and document upload |
| **Doctor (Cardiology)** | `dr.ananya@everwell.demo` | Review pending draft for *Rohan Iyer*, upload discharge docs, monitor *Arjun Verma* |
| **Doctor (Orthopedics)** | `dr.siddharth@everwell.demo` | Monitor *Sunita Sharma* (Knee Replacement rehab) |
| **Patient (English)** | `arjun.verma@everwell.demo` | Active PTCA plan, meds, vitals chart, caregiver handover, AI assistant |
| **Patient (Hindi)** | `sunita.sharma@everwell.demo` | Active TKR plan with Hindi AI assistant preference |

---

## Connecting Live Supabase & Ollama

1. **Supabase**: Run `database/schema.sql` in the Supabase SQL Editor, create private Storage buckets `medical-documents` and `hospital-documents`, set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and set `DEMO_MODE=false`.
2. **Ollama**: Install Ollama locally (`ollama pull llama3.1:8b` and `ollama pull nomic-embed-text`) and ensure `OLLAMA_BASE_URL=http://localhost:11434`. Everwell automatically detects Ollama and switches extraction & RAG from local demo fallback to live LLM inference.
3. **OpenAI-Compatible Provider**: Set `AI_PROVIDER=openai_compatible`, `LLM_API_BASE_URL`, `LLM_API_KEY`, and `LLM_CHAT_MODEL`.

See [`docs/SECURITY_AND_COMPLIANCE.md`](./docs/SECURITY_AND_COMPLIANCE.md) for pre-production legal, privacy, and security requirements.



