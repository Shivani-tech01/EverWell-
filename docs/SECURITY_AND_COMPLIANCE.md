# Security, Privacy & Pre-Deployment Readiness

Everwell handles sensitive health recovery information and enforces defense-in-depth across the database, API, storage, and AI layers.

## Enforced Controls in This Codebase
1. **Strict Server-Side RBAC**: Client-supplied roles are never trusted. Every authenticated request derives the user's authoritative role from server-side records.
2. **Public Superadmin Prevention**: `POST /api/auth/register` explicitly rejects `SUPERADMIN` creation (`403 Forbidden`).
3. **Database Row Level Security (`database/schema.sql`)**:
   - Patients can only view their own active/approved records and cannot alter prescription dosages.
   - Doctors can only access patients explicitly assigned to them in `doctor_patient_assignments`.
   - Hospitals cannot access unrelated patient clinical notes or approve their own verification status.
   - Privileged hospital functions require `verification_status = 'VERIFIED'`.
4. **Private Storage & Short-Lived Signed URLs**: Uploaded discharge summaries and hospital certificates are stored in private buckets/directories and served only after ownership/assignment checks via short-lived signed URLs.
5. **Clinician-in-the-Loop AI & RAG Scoping**: Unapproved discharge drafts and document chunks have `is_approved = FALSE` and are completely excluded from patient dashboards and RAG retrieval until explicit doctor approval.
6. **Immutable Audit Logging**: Verification decisions, doctor plan approvals, prescription edits, task completions, and caregiver handovers record actor, role, previous/new state, timestamp, and reason.
7. **API Hardening**: Helmet HTTP headers, CORS restriction, Express rate limiting, Zod request schema validation, and file MIME/size filtering.

## Mandatory Pre-Production Review (India & General Healthcare)
This codebase uses **100% fictional data** in development and does **not** claim out-of-the-box regulatory certification. Before onboarding real hospitals or processing live patient data, the deploying organization must complete:
- Legal and privacy review under the **Digital Personal Data Protection Act, 2023 (DPDP Act)**, including explicit informed consent workflows, data retention/deletion schedules, and grievance officer disclosures.
- Evaluation of **ABDM (Ayushman Bharat Digital Mission)** / HFR / HPR integration agreements if government registry verification is desired.
- Independent penetration testing, key-management rotation (JWT secrets, Supabase Service Role keys), TLS termination, and encrypted backups.
- Clinical safety governance sign-off confirming physician oversight protocols and emergency escalation SLAs.
