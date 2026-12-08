# Supabase backend

Migrations (apply in order with the Supabase CLI: `supabase db push`, or paste into the SQL editor):

| File | Purpose |
|---|---|
| `20261207000001_schema.sql` | 10 tables + `document_categories`, constraints, indexes, composite ownership FKs |
| `20261207000002_triggers.sql` | new-user bootstrap, mileage tracking, fuel/maintenance → expenses mirroring, system document categories |
| `20261207000003_rls.sql` | Row Level Security on every table |
| `20261207000004_storage.sql` | private buckets `motorcycle-photos`, `receipts`, `documents` + per-user folder policies |
| `20261207000005_motorcycle_notes.sql` | optional motorcycle `notes` |
| `20261207000006_maintenance_module.sql` | 12 service categories, record `provider` / next-due mileage+date / receipt-in-own-folder CHECK, record→reminder same-motorcycle FK, repair expenses categorised as `repair` |
| `20261207000007_fuel_module.sql` | fuel `filled_time`, receipt-in-own-folder CHECK, unique odometer per motorcycle, `check_fuel` trigger (no future date, odometer follows date order) |
| `20261207000008_trips_module.sql` | trip type, start/end location, start/end time, end date, `route` jsonb (GPS-tracked only, ≤2000 points), `check_trip` trigger (no future date, no odometer overlap between trips of a motorcycle); trips never create expenses |
| `20261207000009_expenses_documents.sql` | `accessories` category; manual-expense CHECK (not fuel/maintenance, amount > 0); `guard_expense` trigger (users cannot insert/edit/delete mirrored expenses, no future dates; sync triggers and admin sessions pass); documents `mime_type`/`size_bytes` NOT NULL, unique `file_path`, `check_document` (system or own category only); system categories `purchase`, `maintenance_invoice` |

## Tests
`npm run test:db` applies these exact files to an in-process Postgres (PGlite) with stubs for Supabase's `auth` /
`storage` schemas, then checks RLS isolation between two users, constraints, triggers and storage policies.
This is **not** a substitute for trying them on a real Supabase project (see docs/PROGRESS.md).

## Dashboard settings (cannot be set by migration)
- Auth → URL Configuration → add redirect URL `motocare://auth-callback` (and the Expo Go URL while developing).
- Auth → Providers → Email: keep "Confirm email" on to use the verification flow.
- Never put the `service_role` key in the app; only the anon key goes in `.env`.
