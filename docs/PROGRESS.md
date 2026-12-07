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
