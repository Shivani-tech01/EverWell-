# Everwell Database Architecture

This folder contains the PostgreSQL schema, Supabase Row Level Security (RLS) policies, and fictional development seed data for **EVERWELL**.

## Files
- [`schema.sql`](./schema.sql): Complete normalized relational schema (22 tables), UUID primary keys, foreign keys, indexes, constraints, helper functions, and Supabase RLS policies.
- [`seed.sql`](./seed.sql): Fictional development dataset (2 hospitals, 3 doctors, 4 patients, multi-hospital affiliations, and care assignments).

## Setup on Supabase
1. Create a new Supabase project.
2. Open the **SQL Editor** and run `database/schema.sql`.
3. Create two **private** Storage buckets in Supabase Storage:
   - `medical-documents` (patient discharge summaries and clinical files)
   - `hospital-documents` (hospital registration & verification files)
4. Configure `.env` with `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and set `DEMO_MODE=false`.
5. Create Auth users in Supabase Authentication (never create Superadmin accounts via public registration), then seed `database/seed.sql` matching those user UUIDs.

## Security & Compliance Note
- RLS prevents patients from viewing other patients' records or altering prescription dosages, prevents doctors from accessing unassigned patients, prevents hospitals from viewing unrelated clinical records or approving their own verification, and prevents non-superadmins from performing platform administration.
- All development seed records are fictional. Before deploying with real patient data, conduct an independent legal, privacy, and security review under applicable Indian healthcare and data protection regulations (such as the Digital Personal Data Protection Act, 2023 and ABDM guidelines).
