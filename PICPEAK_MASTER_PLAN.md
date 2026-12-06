# Epix Visuals × PicPeak — Master Plan

> Repo-wide scan, system diagram, improvement list, PicPeak rewiring design, and phased plan with testing.
> Built from a full 3-agent scan (2026-11-30) plus the Claude conversation decisions recorded below.
> Companion docs: `ASSESSMENT.md`, `comprehensive_audit_and_migration_roadmap.md`, `monetization_and_platform_plan.md`.

---

## 0. Decisions already made (from the planning conversation)

These are settled; this plan executes them:

1. **Fork PicPeak, don't rewire it.** Fork from the `stable` branch (MIT license). Keep upstream edits minimal; put all Epix code in `backend/src/ext/` and `frontend/src/ext/` hooked in via `server.js` and `App.tsx`.
2. **Division of ownership:**
   - **PicPeak (own Postgres + own S3 storage):** galleries, photos, proofing, delivery, client-facing links.
   - **Supabase (system of record):** login/identity, clients, bookings, payments/M-Pesa, SMS/WhatsApp/USSD, subscriptions, super-admin, mobile apps.
   - Never run PicPeak on the Supabase database — table name clashes (`events`, `photos`, `invoices`, `feature_flags`), its restore drops the target DB, and it connects as one role so your 372 RLS policies wouldn't apply.
3. **One shared PicPeak instance** for all photographers (target: 500 in a year — one instance each would be 500 containers / 0.5–1 TB RAM). Photographers get a restricted role seeing only `events.created_by` their own events; global settings pages (SMTP, backups, system health, users) hidden from them. Reserve "one DB per photographer inside one process" as the escape hatch if per-photographer email domains/sites/contracts are ever needed.
4. **M-Pesa gate stays:** create the PicPeak event only after the payment callback is **confirmed server-side** (never from the callback alone). Gallery expiry can be "never" (PicPeak already supports `expires_at = null`).
5. **Scale requirements:** 100 simultaneous uploaders, ~50 TB/month per photographer, galleries that never expire. PicPeak as-is cannot do this (all bytes through Node to local disk, 10 MB chunks, ~2 media jobs at a time) → direct-to-storage resumable uploads, gallery-first upload sessions, separate media workers, presigned/CDN downloads.
6. **Payments:** each photographer supplies their own Daraja till where they have one; photographers without keys use a licensed aggregator with sub-accounts (Paystack/Flutterwave-style split payments) — **do not become the party holding funds without legal advice**. Payment links are opaque access tokens (≥128-bit random, hash stored, single-purpose, expiring, never embedding till/price/password).
7. **Piracy deterrence:** PicPeak max protection level (1920×1080 q60), watermark including the viewer's email, originals only after payment via expiring links, `expo-screen-capture` in-app, DRM/short-lived signed streams for video (research pending).

---

## 1. System diagram (repo tree + architecture)

### 1a. Repository tree — what every folder is

```
photography-app-new-app-/
├── app/  services/  lib/  contexts/  components/  types/  constants/  mocks/  modules/
│      └── ROOT EXPO MONOLITH (pre-split combined client+admin app, expo-router)
│          (tabs)=client · (admin)=admin · (user)=review. BROKEN: imports @/services/sms (only exists in admin-app)
│
├── split-apps/
│   ├── admin-app/          └── MOST feature-complete admin mobile app (services/sms.ts, lib/mpesa-*.ts,
│   │   │                       extra settings screens: hub, branding, messaging, mpesa-inbox, portfolio)
│   │   └── supabase/       └── 96 migrations / 53 fns — has M-Pesa C2B+OAuth set no other tree has
│   ├── user-app/           └── client mobile app; ONLY tree with hooks/ + OTA update machinery + k6 load test
│   │   └── supabase/       └── 119 migrations / 52 fns — has gallery_shares, data-export, apk, whatsapp-webhook
│   └── MPESA_GATEWAY_IMPLEMENTATION_PLAN.md, TEST_VERIFICATION_CHECKLIST.md
│
├── supabase/                └── ★ CANONICAL BACKEND ★ 135 migrations · 57 edge functions · newest (20261003)
│   ├── migrations/          └── ⚠ timestamp collisions (20260602000005–10 ×2–3 each)
│   └── functions/           └── auth · uploads (admin_upload_*) · galleries · payments (mpesa-*, stk_push)
│                               · sms/whatsapp/ussd · social · delivery
│
├── photographer-dashboard/  └── ★ THE PHOTOGRAPHER WEB APP ★ Next.js 14, port 3002
│   └── src/app/dashboard/      galleries · clients · upload (3-step wizard) · inbox · transactions ·
│                               bookings · packages · portfolio · bts · calendar · social · notifications ·
│                               support · reviews(ORPHANED) · settings/{receipt,ussid,watermark}
│                               ⚠ no middleware, client-side auth only, token-leak API bug (see §2)
├── super-admin-dashboard/    └── platform ops console, port 3011, role=super_admin only (16 pages)
├── web-onboarding/           └── photographer login/signup front door → hands tokens to photographer-dashboard
├── landing-page/             └── public marketing site + PUBLIC GALLERY VIEWER (/gallery/[id]) — root vercel.json builds THIS
├── web-landing/join.html    └── one-off join card page (hardcoded creds)
│
├── whatsapp-bot/            └── Express+TS Meta Cloud API bot. Regex "AI" intent dispatcher, registration flow,
│                               bookings/clients/galleries queries. ⚠ BUILD-BROKEN imports, no deploy target,
│                               unauthenticated /api/send + /api/broadcast, open CORS, schema.sql never migrated
├── photo_access_editor/      └── SEPARATE product: Flutter desktop + Rust (9 crates), dormant, engines/ = 9 empty dirs
├── epix-shots-gallery-app/   └── EMPTY broken submodule (gitlink, no .gitmodules)
├── scripts/ mocks/ docs/     └── create_admin.js (hardcoded admin@lexnart.com/admin1234), k6 baseline, USSD sim
├── 12 root *.sql             └── 5 real-but-unmigrated fixes · 6 obsolete 42P17-fix cluster · 1 empty (schema.sql)
├── 37 root *.md              └── ~13 planning/specs (keep) · ~19 one-off fix logs (archive) · cruft
└── vercel.json              └── deploys ONLY landing-page/
```

### 1b. Runtime architecture — target state

```
                        ┌──────────────────────────────────────────────┐
                        │              SUPER-ADMIN DASHBOARD          │  provisioning · billing ·
                        │           (Next.js, role=super_admin)       │  subscription · routing · APKs
                        └──────────────┬───────────────────────────────┘
                                       │ administers
   PHOTOGRAPHERS ──login──► ┌──────────▼──────────┐        ┌────────────────────────────────────┐
   (web, 500 target)        │   WEB-ONBOARDING    │        │  PICPEAK FORK  (1 shared instance)  │
                            │  (Next.js front door)│        │  ─ own Postgres + own S3 bucket    │
                            └──────────┬──────────┘        │  ─ galleries, photos, proofing,     │
                                       │ token handoff     │    delivery, client links          │
                            ┌──────────▼──────────┐        │  ─ frontend: PicPeak pages +        │
                            │ PHOTOGRAPHER-DASH   │        │    ported Epix pages (src/ext/)     │
                            │ (Next.js :3002)     │───────►│  ─ photographer role (own events)   │
                            │  ← REWIRED TO PP →  │ bridge │  ─ ext/: M-Pesa · SMS · login-xchg   │
                            └──────────┬──────────┘        └───────────────┬────────────────────┘
                                       │                                   │
   CLIENTS ◄── SMS / WhatsApp / app ──►│                                   │ uploads direct-to-S3
        │                             │        ┌────────────────┐          │ (resumable, presigned)
        │                             └───────►│    SUPABASE     │◄─────────┘
        │                                      │ system of record│  mirror: gallery/payment status
        └── mobile app (client+admin) ───────►│ identity · clients│ ◄─ M-Pesa · Africa's Talking
                                               │ bookings · money ·│    SMS/WhatsApp/USSD · KES 500
                                               │ subs · 135 mig · │    subscriptions · super-admin
                                               │ 57 edge funcs    │
                                               └───────┬──────────┘
                                                       │
        WHATSAPP BOT (Express, Meta Cloud API) ────────┘   (register clients · bookings queries)
        landing-page (public gallery viewer) ──────────────┘   → becomes PicPeak public gallery over time
```

**Data flow of a gallery (target):** client booked in Supabase → photographer uploads (direct to S3, gallery session with expected counts) → **after M-Pesa payment is server-confirmed**, bridge creates PicPeak event (password = the Supabase `access_code`, `ABC-1234` always ≥6 chars) → share link returned (`GET /v1/events/{id}/share-link`) and sent via existing SMS/WhatsApp functions → client proofs (favorites, ratings, colour labels) → webhook/poll returns marks to the dashboard → photographer edits in Lightroom (plugin pulls marks onto RAWs) → re-publish finished renders.

---

## 2. Improvements & upgrades (from the scan)

### P0 — Security / broken now

| # | Issue | Where |
|---|---|---|
| S1 | **API returns raw login token** in response body, no rate limit, service-role client | `photographer-dashboard/src/app/api/web-login-request/route.ts:69` |
| S2 | `verify-login-token` passes a UUID as email to `generateLink()` → session never created (flow broken) | `photographer-dashboard/src/app/api/verify-login-token/route.ts:47` |
| S3 | **No `middleware.ts` anywhere** — all Next.js dashboards guard auth client-side only | photographer-dashboard, super-admin-dashboard, landing-page, web-onboarding |
| S4 | **Unauthenticated `POST /api/send` and `/api/broadcast`** (SMS/WhatsApp spam vector) + `cors()` wide open | `whatsapp-bot/src/api/routes.ts`, `src/index.ts:14` |
| S5 | **APK API routes construct service-role client with no auth check** (`latest`, `list`, `version-config`) | `super-admin-dashboard/src/app/api/apk/*/route.ts` |
| S6 | **Hardcoded admin bootstrap credentials** `admin@lexnart.com` / `admin1234`, prints password | `scripts/create_admin.js` (+ duplicates in both split-apps) |
| S7 | **Two different Supabase projects hardcoded**: `ujunohfpcmjywsblsoel` (mobile) vs `gghqurnamjdxoriuuopf` (all web dashboards) — is this intentional split or drift? Must reconcile before any bridge | `app.config.js:8` vs `photographer-dashboard/src/lib/supabase.ts:3` |
| S8 | Supabase URL + anon JWT hardcoded inline in 6+ files; `SUPABASE_SERVICE_ROLE_KEY` client imported without `server-only` guard | see scan; anon key is public-by-design but must come from env |
| S9 | Never unlock galleries from an M-Pesa callback alone — add server-side status query, dedupe `CheckoutRequestID`, store raw callbacks | `mpesa-callback`, `payment_callback` |
| S10 | Until-change needs OTP + waiting period + alert (fraud control from plan) | super-admin settings |

### P1 — Broken functionality

- `npm start` fails: `package.json:6` `prestart` has invalid JS `{recursive:force:true}` (SyntaxError) — only `start-web*` works.
- Root monolith imports `@/services/sms` which only exists in `split-apps/admin-app`.
- `whatsapp-bot` **does not compile**: `src/handlers/register.ts` + `queries.ts` use `../../` where `../` is needed; `npm run migrate` points to a missing file; no ESLint config.
- Missing-but-linked routes: `/subscription-expired`, `/auth/{instagram,facebook}/callback` (social OAuth broken).
- Orphaned `reviews` page in photographer-dashboard (no nav link).
- `whatsapp-bot/src/database/schema.sql` never applied as a migration and its `support_tickets` **collides** with the real `support_tickets(user_id,…)` table.
- `epix-shots-gallery-app/` gitlink with no `.gitmodules`.
- Migration timestamp collisions in `supabase/migrations/` (3× `20260602000005`, etc.).

### P2 — Hygiene / consolidation (biggest wins)

1. **Three forks of the mobile app** (root monolith, admin-app, user-app) with diverged `services/`, `lib/`, `contexts/` — pick the split pair as canonical, archive the root monolith, or extract a real shared package.
2. **Three Supabase trees** — make root `supabase/` the only one; port admin-app's M-Pesa C2B/OAuth functions and user-app's OTA/whatsapp-webhook functions **into root** before deleting the forks.
3. **Docs cleanup:** archive ~19 one-off fix logs (17 byte-identical copies in split-apps) to `docs/archive/`; keep ~13 planning docs. Remove cruft: `implementation_plan.md.resolved`, `implementation_plany`, 0-byte `schema.sql`/`check_schema.sql`/`favicon.svg`, `app.json.backup`, empty `.vscode/settings.json`.
4. **SQL cleanup:** move the 5 real root SQL fixes into `supabase/migrations/`; delete the 6 obsolete 42P17 files (already superseded by migrations) — also their byte-identical copies in both split-apps.
5. **`photo_access_editor/`** (dormant, different product) and empty `epix-shots-gallery-app/` → separate repos or archive.
6. No CI: no `.github/` workflows, no root `.env.example`, `legacy-peer-deps=true` papering over conflicts, three Next apps dev-colliding on port 3002.
7. **WhatsApp bot**: decide its future — either finish it (fix imports, migrate schema, authenticate endpoints, add deployment) or fold its flows into the bridge. Note it's currently undeployed and uncalled by anything else.

---

## 3. Rewiring the photographer dashboard onto the PicPeak fork

**Principle: `photographer-dashboard/` pages that duplicate PicPeak features are replaced by PicPeak's own pages; pages that don't (M-Pesa, SMS credits, support, USSD, subscriptions) are ported into the fork's `frontend/src/ext/` against Supabase.**

### 3a. Keep vs replace vs port

| photographer-dashboard page | Fate |
|---|---|
| `galleries`, `upload` (gallery + photo delivery) | **Replace** with PicPeak events/photos pages. Supabase `galleries` rows remain the mirror + source for mobile/USSD. |
| `clients` | **Keep** (Supabase is system of record) — port as an `ext/` page reading Supabase directly. |
| `inbox` (client messaging), `notifications`, `support` | **Port** to `ext/` (they're Supabase tables + edge fns). |
| `transactions`, `settings` (M-Pesa till, SMS credits, receipt, USSD) | **Port** — PicPeak has no M-Pesa; add it as a payment provider beside Stripe/Snipcart per the plan. |
| `bookings`, `calendar`, `packages`, `portfolio`, `bts`, `social` | **Evaluate:** PicPeak already has calendar/booking/quotes/invoices — for v1 keep Supabase versions in `ext/`, then adopt upstream versions where they win. |
| `reviews` (orphaned) | Delete or port. |
| `/login` token-receiver | **Replaced by the login exchange**: verify Supabase token → map to PicPeak admin user → issue PicPeak session (auth middleware untouched). |

### 3b. New/changed plumbing

- **Bridge service** (in fork): `backend/src/ext/` modules — `login-exchange`, `mirror` (PicPeak event/gallery/payment status → Supabase `galleries` + `picpeak_event_id/slug/share_url` columns), `mpesa-provider`, `sms-notify`.
- **API routes must be authenticated** (S3) — every new route verifies the Supabase session AND gallery ownership.
- **Never list events straight from PicPeak** — keep photographer→event mapping in the DB (one admin token sees everything).
- **Ownership:** restricted `photographer` role (no `settings.*`, `system.*`, `email.*`, `users.*`, `events.view_all`).
- **Password reuse:** PicPeak gallery password = Supabase `access_code` (`ABC-1234` ≥ 6 chars OK). Generate/store it ourselves (PicPeak never returns it).
- **Upload path:** for scale, photographer-dashboard's 3-step wizard becomes: create gallery → open upload session (expected file count/sizes/checksums) → direct-to-S3 resumable → publish+notify on verification. Initially reuse existing `admin_upload_*` + `upload_sessions` concept.
- **Public gallery:** `landing-page/`'s `/gallery/[id]` eventually proxies/redirects to PicPeak's public gallery (keeps deep links `epix-visuals://gallery?autoUnlock=` working).

---

## 4. Phased plan (with testing)

### Phase 0 — Repo stabilization (before any fork work) · ~1 week
- Fix P0 security items S1–S6, S9 (token leak, verify-login-token bug, middleware, bot endpoints, admin creds, M-Pesa callback confirmation).
- **Reconcile the two Supabase projects (S7)** — decide which project is production; env-var everything (kill hardcoded JWTs).
- Fix `prestart`, root `@/services/sms` import, whatsapp-bot imports or quarantine the bot.
- Consolidate: root `supabase/` canonical; port split-apps-unique functions; archive duplicate docs/SQL; empty-file/cruft deletion.
- **Tests:** enable `PHASED_TASK_PLAN.md` Phase 6 (type-check, lint, existing jest suite); add CI (GitHub Actions) running lint+typecheck+jest; add `DEPLOYMENT_CHECKLIST.md` execution.

### Phase 1 — PicPeak fork baseline · ~1–2 weeks
- Fork `PicPeak/picpeak` **`stable`** branch; document the update-merge ritual.
- Stand up dev stack (docker compose: PicPeak + its Postgres + Redis + ML + S3-compatible store e.g. MinIO).
- Create `backend/src/ext/` + `frontend/src/ext/` scaffold with tiny registrations in `server.js`/`App.tsx`.
- **Tests:** upstream Jest+Playwright green on our fork before any edit (baseline), then after scaffold.

### Phase 2 — Roles & isolation (the make-or-break) · ~2 weeks
- Define the `photographer` role (no `settings.*`, `system.*`, `email.*`, `users.*`, `events.view_all`); hide global settings pages.
- **Automated isolation test:** create photographers A and B; call every admin route with A's session against B's event/photo IDs → must be 403/404. Cover the unaudited groups: dashboard stats, archives, guests, categories, public routes, `/api/v1` token routes. Run it **on every upstream merge**.
- Load test: 50 photographers uploading concurrently (k6 exists at `split-apps/user-app/scripts/load-testing/k6-baseline.js` as a model).
- Gate: no cross-photographer leak → proceed; any leak → patch + regression test.

### Phase 3 — Login exchange & bridge · ~2 weeks
- Supabase token → PicPeak session route (auth middleware untouched).
- Mirror job: event/gallery/payment status → Supabase `galleries` (new `picpeak_event_id`, `picpeak_slug`, `picpeak_share_url` columns); keep mobile app + USSD working.
- M-Pesa as a PicPeak payment provider (ext module), still calling your edge functions.
- **Tests:** unit tests on the exchange + mirror; E2E: signup (web-onboarding) → login (one sign-in) → gallery visible in both systems; failure-path tests (expired token, unmapped user, Supabase down).

### Phase 4 — Photos & payments integration · ~2–3 weeks
- Gallery-first upload sessions with expected file counts/checksums; direct-to-S3 resumable uploads (replacing the Node-disk path for large files); publish+notify only when verified.
- Create PicPeak event **only after server-confirmed M-Pesa payment**; dedupe on `CheckoutRequestID`; never unlock from callback alone.
- Share-link delivery through existing SMS/WhatsApp functions; omit `customer_email` to avoid duplicate mails; tokenized payment links (≥128-bit, hash-stored, expiring).
- **Tests:** payment E2E on Daraja sandbox (happy path, forged callback, duplicate callback, timeout-then-query), upload session integrity (missing/extra/checksum-mismatch files), 429 backoff on the 300-req/15-min limit, webhook signature verification (`X-PicPeak-Signature` HMAC-SHA256).

### Phase 5 — Dashboard rewiring · ~2–3 weeks
- Swap `galleries`/`upload` pages for PicPeak pages; port keepers (`clients`, `transactions`, `inbox`, `settings`, `support`) into `ext/`.
- Proofing view: `GET /v1/events/{id}/photos?marked_only=true&mark_source=client` + poll (stable channel) or webhook (beta).
- Retire `landing-page` public gallery → PicPeak public gallery behind the same URLs.
- **Tests:** route-level auth tests (S3 regression), ownership checks on every new route, visual/E2E walkthrough of the 15 sidebar pages, deep-link handoff (`epix-visuals://`) still works.

### Phase 6 — Scale hardening · ~2–4 weeks
- Load test: 100 concurrent uploaders; media workers scaled separately from serving; presigned/CDN downloads; sticky-routing check (chunks must leave the Node disk path).
- Storage: S3 lifecycle → B2/R2 cold tier; retention/quota tied to the KES 500 plan (never-expiring galleries count against quota).
- Upstream-merge safety: isolation test + upstream suite in CI on every merge; keep our footprint in `ext/`.
- **Gate:** performance budgets met before first real photographer onboards.

### Phase 7 — Pilot & rollout
- Onboard 1–5 real photographers; daily M-Pesa reconciliation; support path via bot/dashboard.
- Only then scale toward 500.

**Standing tests (run continuously):** upstream PicPeak suite + isolation test on every merge · E2E login/gallery/payment journeys · k6 load baselines · M-Pesa reconciliation job · dependency on `PHASED_TASK_PLAN.md` Phase 6 (typecheck/lint/E2E) turned on in CI.

---

## 5. Immediate next actions (this week)

1. Answer the S7 question: **one Supabase project or two?** (blocks everything)
2. Fix P0 security items in `photographer-dashboard` + `whatsapp-bot` (Phase 0)
3. Fork PicPeak `stable` and stand up the dev compose stack (Phase 1)
4. Decide whatsapp-bot's future: finish or fold into the bridge
