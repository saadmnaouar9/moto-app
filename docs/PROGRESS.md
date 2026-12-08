# Progress

## Phase 1 — Setup, architecture, navigation, design system ✅
- Expo SDK 58 project, strict TypeScript, Expo Router, dependency set verified with `expo install --check`.
- Design tokens (light/dark, orange accent), contrast-tested palette, Inter typography, crossfade theme switching.
- Primitives: Text, Icon, PressableScale, Card, Button, IconButton, Badge, Segmented, Input, ListRow, SectionHeader, Skeleton, ProgressBar, EmptyState, ErrorState, Sheet, ConfirmDialog, Toast.
- Custom animated 5-tab bar with haptics. fr/en/ar translations with key-parity test; RTL switching (applies after restart).
- Profile: working theme (system/light/dark), language and haptics settings, persisted. Dev-only design-system gallery.
- Home/Maintenance/Trips/Expenses show honest empty states until their phases.

Verified: `tsc` clean, `expo lint` clean, 18 Jest tests pass, Android bundle export succeeds.
Not verified: on-device rendering/animation (no emulator run yet).

### Phase 1 review artifacts
Screenshots (dark + light, 390×844 @2x, rendered from the web export in headless Chrome): `docs/screenshots/` — open `docs/screenshots/index.html` for a side-by-side view.
These are web renders, not native device captures; native fonts, shadows and haptics can differ slightly.


## Phase 2 — Authentication, database, demo data ✅ (backend unverified on real Supabase)
**Database** (`supabase/migrations`): 10 required tables + `document_categories`; foreign keys, check constraints,
indexes; composite `(motorcycle_id, user_id)` FKs so a row can never point at another user's motorcycle; RLS on every
table; private storage buckets with per-user folder policies; triggers for profile bootstrap, mileage tracking and
fuel/maintenance → expense mirroring. Document categories are data (configurable), nothing legal is hardcoded.

**Auth**: Supabase client with chunked SecureStore session storage and PKCE; login, signup (zod + react-hook-form),
forgot password, email verification (resend with cooldown), deep-link callback route; typed error mapping (fr/en/ar).

**Route guard** (`Stack.Protected`): loading (splash held, no login flash) · signed in · signed out · expired session
(banner on login, server re-validation on app foreground, offline never logs out) · logout (confirm dialog, local state
always cleared, history cannot re-enter protected screens).

**Profile**: account card (initials, name, email, edit-name sheet), theme, language, haptics, secure sign-out.

**Demo mode** (dev builds only, only when Supabase is not configured): deterministic, realistic Moroccan sample garage
(2 bikes, fuel, maintenance incl. overdue/upcoming, trips, expenses, documents incl. expiring/expired).

### Verification
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `expo lint` | clean |
| Jest | 81 tests / 7 suites pass |
| `npm run test:db` (PGlite) | 16/16 pass |
| Browser navigation flow (dev server, headless Chrome, dark+light) | 68/68 pass |
| Android export | succeeds (8.9 MB bundle) |

### Not verified / known limits
- **Nothing was run against a real Supabase project.** SQL ran on PGlite (real Postgres engine) with stubbed `auth`/`storage`;
  the SDK calls (signUp, signIn, resend, reset, exchangeCodeForSession, getUser) are unit-tested only through error mapping
  and store logic, not against a live server. Email verification / reset deep links need the redirect URL set in the dashboard.
- No device/emulator run; SecureStore chunking is tested with a mock, not the real Keychain/Keystore.
- Screenshots are web renders of the dev build.
- Arabic RTL still needs an app restart to apply.

---

## Phase 3 — Motorcycle garage & home dashboard

### Delivered
**Garage**: list, detail, add, edit, delete (confirmation dialog, cascades history), multiple bikes with a switcher on the
dashboard and a "use this bike" action. Fields: brand, model, year, cc, registration, mileage, purchase date, tank,
average consumption, photo, notes. Zod validation (year range, no future date, mileage cannot go below recorded
readings, duplicate registration) with fr/en/ar messages. Photo pipeline: permission, picker, type/size validation,
resize + JPEG compression, private-bucket upload, signed-URL display; the record is saved first and a photo failure is
reported without losing data. A newly added bike becomes the selected one.

**Dashboard** (every figure computed by pure, unit-tested domain code from the bike's records — nothing hardcoded):
hero card, estimated range gauge (measured consumption when >=2 full-to-full intervals, else the declared figure; stale
warning), next maintenance (overdue / due soon / upcoming), month-to-date expenses vs the same days last month,
fuel stats (average, last fill, cost/km, price/L, sparkline), recent activity, quick actions.
Quick actions are intentionally **disabled "Bientôt" tiles** until Phases 4–7 build the entry screens (no dead buttons).

**Schema**: one migration only (`20261207000005_motorcycle_notes.sql`, optional `notes`, <=1000 chars). RLS unchanged.
**Design**: brand fill #FF6B35 in both themes with dark on-accent text; `accentText` token (darker orange in light mode)
for orange text so contrast passes.
**Bug found by the browser suite and fixed**: after adding a bike the stale-selection repair snapped the selection back to
the first bike; the saved bike is now written into the cached list before it is selected.

### Verification
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `expo lint` | clean |
| Jest | 186 tests / 11 suites pass (domain calcs, garage CRUD, selection, mappers, dashboard + garage screens in both themes, empty/error states) |
| `npm run test:db` (PGlite) | 17/17 pass |
| Browser suite (dev server, headless Chrome, dark+light) | all pass: auth protection of `/garage*` (no loops), dashboard, switching, add/validation/duplicate/photo upload, edit, delete + confirm, not-found, empty garage + dashboard, EN/AR |
| Android export | succeeds |

Screenshots: `docs/screenshots/phase3/`.

### Not verified / known limits
- Nothing ran against a real Supabase project (SupabaseRepository is covered by mapper tests and the PGlite schema tests only); no device/emulator run; screenshots are web renders.
- Photo upload was exercised through the web file chooser against the demo repository, not real Storage.
- Purchase date is a masked text field, not a native date picker.
- Arabic RTL still needs an app restart to apply.
- Quick actions are disabled until Phases 4–7.

---

## Phase 4 — Maintenance management

### Delivered
**Records** (`/service/*`, the Maintenance tab stays at `/maintenance`): add, view, edit, delete (confirmation), search + category
filter (accent/case-insensitive over title, notes, garage), scoped to the selected motorcycle. 12 categories (engine oil, oil filter,
air filter, brake pads, brake fluid, tires, chain, battery, spark plug, general service, repair, custom). Fields: title, date, mileage,
cost (MAD), notes, garage/provider, receipt image, next-maintenance mileage and/or date.

**Reminders** (user-defined only: no manufacturer intervals or legal requirements are shipped): create/edit/pause/delete, intervals in
km and/or days. Status = overdue / due soon (<=300 km or <=7 days, a display threshold, not an interval) / upcoming; completed work
is the history. A reminder's live due point comes from the LATEST record linked to it, so editing or deleting a record is reflected
everywhere without writing the reminder back. Entering "next maintenance" values on a record with no reminder creates one from the
user's own gap (next − current). "Mark as done" opens the form preset with that reminder.

**Maintenance screen**: overdue, upcoming, statistics (total, this year, average, cost/km, by category), recent history, add action.
**Home dashboard**: the next-maintenance card now evaluates reminders against actual records; the "Entretien" quick action is live
(fuel / expense / trip remain disabled until their phases).

**Data**: migration `20261207000006` (see supabase/README.md). Expenses: still one mirrored row per record via DB trigger (demo
repository mirrors the same rules); repairs become `repair` expenses; cost 0 removes it; delete removes it; edits update in place.
Receipts: private `receipts` bucket, path must be inside the owner's folder (CHECK + storage policy), signed URLs for display.
The saved row is written into the query cache before navigation, so the next screen never sees a stale list.

### Verification
| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `expo lint` | clean (0 warnings) |
| Jest | 269 tests / 13 suites (domain boundaries, CRUD, ownership, expense sync, service layer, forms, dashboard integration, screens in dark/light, fr/en/ar, empty/error states) |
| `npm run test:db` (PGlite) | 28/28 (11 new: categories, boundaries, receipt folder, ownership isolation, same-motorcycle reminder link, expense sync incl. repair/zero/delete) |
| Browser suite, dark+light (dev server, headless Chrome) | 104/104: auth protection of every `/service*` route, add (validation, receipt upload incl. non-image rejection, auto-reminder), detail, edit, delete + confirm, history search/filter/empty, reminders CRUD, mark-done → dashboard change, expense totals synced, bike switching, empty states, EN + AR |
| Regression: Phase 2 navigation / Phase 3 garage browser suites | 68/68 and 68/68 |
| Android export | succeeds |

Screenshots: `docs/screenshots/phase4/`.

### Not verified / known limits
- Nothing ran against a real Supabase project (SupabaseRepository = mapper tests + PGlite schema tests only); no device/emulator run; screenshots are web renders; receipt upload exercised via the web file chooser against demo data, not real Storage.
- Receipts are images only (JPEG/PNG/WebP); the bucket also allows PDF but the picker does not offer it.
- Saving a record plus its auto-created reminder is two requests (rolled back best-effort on failure), not one DB transaction.
- ~~Deleting the only record linked to a reminder leaves the reminder with stale values~~ — fixed in Phase 5 (see below).
- The "due soon" window (300 km / 7 days) is fixed, not user-configurable yet.
- Dates are masked text fields, not native pickers. Arabic RTL layout still needs an app restart to apply.

## Phase 5 — Fuel management

**Records**: add / details / edit / delete (confirmation) / search + filters (text, full/partial, period, explicit date range), isolated per
selected motorcycle. Fields: date, time, odometer, litres, total price, price per litre (always derived, 3 decimals), full/partial, station,
notes, optional receipt (private `receipts` bucket, same pipeline as maintenance). Validation (fr/en/ar): positive litres, non-negative price,
integer odometer, valid date/time, no future date, no duplicate odometer, odometer must follow date order.

**Calculations** (`src/domain/fuel.ts`, `fuelAnalysis.ts`, pure + unit-tested): consumption from full-to-full intervals only (partial fills are
added to the closing full fill and never start/end an interval); spending by period and by month; average price/L; cost per km; range estimate;
consumption trend (needs ≥3 intervals) and price trend (≥3 fills). Contradictory entries (odometer not advancing, date going backwards) are skipped
and counted; implausible intervals (missed fill) are excluded and explained. Insufficient data shows what is missing (e.g. "1 more full fill"), never a number.

**Screens**: `/fuel` (range, consumption, spending with period switch + 6-month bars, latest fills), `/fuel/history`, `/fuel/new`, `/fuel/[id]`, `/fuel/[id]/edit`.
Full fills = solid accent bubble + "Complet"; partial = dashed amber bubble + "Partiel". Reached from the dashboard (fuel quick action is now live;
range, fuel and monthly-fuel cards open it).

**Dashboard**: new "Carburant ce mois-ci" card (monthly fuel spend from the records + latest fill and its age), range/consumption cards with
honest empty/insufficient states and an add-a-fill action.

**Expenses**: one fuel record = one `fuel` expense (DB trigger `sync_expense_from_fuel`; demo mirrors it, including zero-price fills). Writes are
atomic: a failed save leaves neither record nor expense, and retrying yields exactly one of each. `checkFuelExpenseSync` detects drift (missing /
mismatched / duplicate / orphan mirrors); `resyncFuelExpenses` (and a "Réparer" banner on the fuel screen) rebuilds missing or stale mirrors without duplicating.

**Phase 4 limitation resolved**: deleting (or re-pointing) the only record linked to a reminder now freezes the reminder at the state it had, so it
becomes a normal independent reminder (same due values, still editable). Reminders with other linked records, or none, are untouched. The delete dialog says so.

**Data**: migration `20261207000007` (time, receipt path, unique odometer per motorcycle, future-date + odometer/date-order trigger). Seed data unchanged in shape.

### Verification
| Check | Result |
|---|---|
| `tsc --noEmit` / `expo lint` | clean / clean (0 warnings) |
| Jest | 371 tests / 16 suites (new: fuel domain + repository + sync failure/recovery 47, fuel screens/dashboard dark+light+fr/en/ar 49, reminder independence 6) |
| `npm run test:db` (PGlite) | 41/41 (13 new fuel tests: fields, CHECKs, duplicate odometer, order, future date, ownership, expense 1:1 incl. zero price, failure + drift recovery, cascade) |
| Browser suite Phase 5, dark+light | 79/79 (auth protection, quick action, validation, live price/L, save → one expense, edit in place, delete + confirm, history filters, partial vs full, empty/insufficient states on a new bike, EN + AR) |
| Regression browser suites (Phase 4 / 3 / 2) | 104/104, 68/68, 68/68 |
| Android export | succeeds |

Screenshots: `docs/screenshots/phase5/` (dark + light).

### Not verified / known limits
- Nothing ran against a real Supabase project (SupabaseRepository = mapper + PGlite schema tests); no device/emulator run; screenshots are web renders; receipts exercised only with demo data.
- Arabic RTL mirroring is not applied on web and otherwise needs an app restart (pre-existing behaviour); Arabic was checked for text only.
- Range is an estimate (no gauge reading); it is flagged unreliable after many km without a full fill.
- Orphan/duplicate fuel expenses are reported but cannot be removed from the app (no expense-delete API yet; Phase 6+ expenses module).
- Time is stored as a plain local time without timezone; the DB tolerates a one-day clock skew for "no future date".
- Dates/times are masked text fields, not native pickers.

## Phase 6 — Trips & GPS tracking

**Implemented**
- Trip CRUD (create / view / edit / delete), per-motorcycle isolation, favorites, type (personal / commuting / touring / other), start/end location, start/end date + time, start/end odometer, distance computed as end − start, destination, notes.
- History with search (title, place, note, date, type label) and filters (type, favorites, GPS, period, date range); empty / no-result / error / loading states.
- Details: distance, duration, average speed, start/end info, route trace when GPS data exists, GPS-vs-odometer mismatch warning, fuel fills during the trip (read-only), favorite toggle.
- Optional foreground GPS tracking (`expo-location`, behind an injectable `LocationApi`): explicit consent screen, permission requested only when the user taps "start", tracking indicator on every screen while active, signal quality, point validation (accuracy ≤ 50 m, jitter, speed jumps), interruption handling (new segment, gap adds no distance), stop → review → save (prefilled form, end odometer is an editable suggestion) or discard (with confirmation). Denied / blocked / error states with manual-entry fallback.
- Dashboard: month distance + trip count + recent trips from real records, live "Trajet" quick action. Trips tab replaces the placeholder.
- Expenses: trips never create or copy expenses; fuel during a trip is shown read-only with an explanation.
- Migration `20261207000008_trips_module.sql` + 8 DB tests (49/49 on PGlite).

**Tests**: tsc, lint (0 warnings), Jest 472/472, DB 49/49 (PGlite), Playwright Phase 6 suite (both themes, fr/en/ar), Phase 2/3/4/5 browser suites re-run, Android export OK.

**Known limitations**
- No real GPS, device or Supabase testing. Browser GPS checks use Chrome's *emulated* geolocation; `expo-location` was never run on a phone.
- Foreground only: no background tracking, no foreground service. Leaving the app / locking the screen loses positions (flagged in the UI); a session lives in memory and is lost if the app is killed.
- No map tiles (no map library in the stack): the route is an SVG trace without base map.
- Interruption (>90 s gap) is covered by unit tests only, not by the browser suite.
- RTL mirroring is not applied on web (pre-existing); Arabic strings render but layout mirroring needs a native build.

### Phase 6 follow-up — session persistence, regression run, visual fixes

**GPS session persistence (still foreground-only)**
- An unfinished session (active or reviewed-but-unsaved) is saved locally: accepted points (simplified to ≤ 600 so the record stays small), distance, counters, timestamps, current segment, phase, tied to the signed-in user. Writes are throttled (≤ 1 per 10 s, immediately on phase change and when the app leaves the foreground).
- Storage: native = OS secure store (Keychain / Keystore-backed, via the existing chunking `secureStorage`); web (dev/demo only) = `sessionStorage`, never `localStorage`.
- After a restart the session is restored as **recovered**: not tracking, GPS is not started, no permission is requested. A warning banner and a dedicated screen state that tracking did not continue while the app was closed, and offer **resume** (explicit consented action: permission prompt, then a new segment starts, so the closed period is never bridged or counted), **finish with what was recorded** (ends at the last recorded position) or **delete** (with confirmation). A reviewed trip comes back as review with a "recovered" note.
- Cleared after a successful save and after an explicit discard. Corrupted, inconsistent, other-user or older-than-14-days data is ignored and deleted. Duplicate/concurrent restores share one read and never create two sessions. A failing write/delete never breaks tracking or the UI. Signing out stops the watcher but keeps the local copy for the same user.
- `applyFix` only gained `breakNext` (forces a new segment on the first accepted point after a resume); distance/filter logic is unchanged.

**Visual fixes**: the discard dialog confirm button now reads "Supprimer" (no wrapping); real zero-trip Trips empty state captured in both themes; review and discard dialogs re-checked in both themes.

**Known limitations (added)**
- Persistence has only been exercised with an in-memory fake and the web `sessionStorage` path in a browser; the native secure-store path was not run on a device.
- The restored trace is simplified (≤ 600 points); distance is exact because it is stored separately.
- If the app is killed, positions between the last save (≤ 10 s earlier, or the moment it left the foreground) and the kill are lost.
- Resumed trip duration is wall-clock (start → end) and includes the closed period, which is shown as an interruption, not as tracked distance.

## Phase 7 — Expenses & Documents

### Delivered
**Expenses**
- Expenses tab: period totals (month / year / all) with month-to-date delta, count, average, biggest expense, automatic-vs-manual split, category breakdown (stacked bar), 6-month trend with average of completed months, recent list; scope toggle all motorcycles / selected motorcycle.
- Manual expenses: add / details / edit / delete (with confirmation). Categories: fuel, maintenance, repairs, insurance, registration, equipment, **accessories** (new), other. Fuel and maintenance are *not* selectable manually: they exist only as mirrors of fuel / maintenance records.
- Automatic expenses are clearly badged, read-only, explain why, and link to their source record (the app switches to that bike first). Editing or deleting the source updates the mirror (no duplicates); totals follow.
- History: search (description, localized category, date, amount) + filters (categories, automatic/manual, motorcycle incl. "none", inclusive date range, min/max amount), live count and total. CSV export (web download; native share sheet), BOM, localized headers, formula-injection neutralised.
**Documents vault**
- Per-motorcycle or general documents; categories registration, insurance, technical inspection, purchase, maintenance invoice, driving licence, other (custom title). Fields: title, category, issue date, expiry date, notes, file, motorcycle.
- Statuses Valid / Expiring soon / Expired / No expiry; the warning period is chosen per document (presets 7–90 d or any 0–365) with a persisted default in settings. No legal period is hardcoded.
- Files: image (JPEG/PNG/WebP) or PDF, ≤ 10 MB, type decided by magic bytes (disguised/mismatched/empty/oversized files rejected before upload), image preview via short-lived signed URL, PDF opens in the browser (no in-app PDF renderer).
- Upload safety: validate → upload → write row; row failure removes the new file; replace removes the old file only after the row points at the new one; delete removes row then file; an orphan sweep removes unreferenced files older than 15 min.
**Dashboard**: recent expenses card, documents card (expired / expiring, real data), live "Dépense" quick action (no "Bientôt" left).
**Database** (migration 0009): see supabase/README.md. Private `documents` bucket (already owner-scoped), unique file path, category ownership trigger, manual-expense rules and mirrored-expense guard.
**i18n**: fr / en / ar blocks for expenses, documents and dashboard; a test checks every literal key and runtime key family exists in all three languages.

### Verification
Final: tsc clean; expo lint clean; DB tests 62/62; Jest 24 suites / 644 tests; browser suites nav 68, g 68, m 104, f5 78, f6 144, f7 139 (0 FAIL); Android export OK.

### Not verified / known limits
- Nothing was run against a real Supabase project or real Storage; Supabase repository, storage policies (PGlite stub only) and signed URLs are untested live. Demo storage is an in-memory map, separate from production.
- File picking was emulated in Chrome (file chooser); native document picker, camera and device share sheet were not run on a device.
- PDFs are opened externally, not rendered in-app. No custom document categories can be created (data model supports them).
- Expiry is computed in the app; no push/local notifications are scheduled for documents yet.
- RTL layout mirroring is not applied on web (pre-existing).
- The orphan sweep and Supabase file listing (`storage.list`, limit 1000) are untested live.
