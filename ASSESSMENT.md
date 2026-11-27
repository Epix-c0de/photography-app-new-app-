# Repository Assessment (Phase 1 — read-only)

**Repository:** `Epix-c0de/photography-app-new-app-`  
**Reviewed ref:** `main` at `14c9fa432cb8e3d34db350cc5935e6086bd97427`  
**Scope note:** This is a large multi-project repository. I inspected the root inventory, the root/landing-page/dashboard manifests and configs, representative Expo authentication/routing and Supabase client code, the documented root schema, and selected API/security files. I did not install dependencies, run builds/lint/type checks, query the live Supabase project, inspect every screen/migration/function, or inspect every file in the large Flutter/Rust editor and split-app projects. Those findings are explicitly marked unverified or sampled rather than guessed. No secret values are reproduced. This report is an assessment only; no application code was changed.

## Repository map

The root app is Expo Router / React Native, not a root Next.js app. The separate `landing-page/`, `photographer-dashboard/`, `super-admin-dashboard/`, `web-onboarding/`, and split app folders make this a multi-project repository. `vercel.json` currently targets `landing-page`.

```text
.freebuff/                 tool/project metadata
.opencode/agents/          agent guidance
.vscode/                   editor settings
__tests__/                 root-app tests and test specs
app/                       Expo Router screens and route groups
assets/                    mobile icons and images
components/                reusable root-app UI components
constants/                 app constants
contexts/                  app auth/branding contexts
docs/                      image handling guidance
landing-page/              Next.js public website, APIs and components
lib/                       root-app clients, helpers, caching and networking
mocks/                     test/demo data and mock helpers
modules/local-sms-gateway/ local Expo native module
photo_access_editor/       Flutter desktop photo editor plus Rust services (large; sampled)
photographer-dashboard/    separate Next.js photographer dashboard
scripts/                   root tooling/admin scripts
services/                  root service modules (contents not exhaustively sampled)
split-apps/                separated admin and user app projects + notes/sql
supabase/                  root Supabase config, schema, functions and migrations
super-admin-dashboard/     separate Next.js super-admin dashboard
 types/                    root TypeScript contracts
web-landing/               standalone HTML join/onboarding artifact
web-onboarding/            separate Next.js onboarding project
whatsapp-bot/              separate TypeScript bot project
```

### Observed nested directory inventory

- `__tests__/specs/{critical-fixes-task-plan,unassigned-users-and-security}/`
- `app/(admin)/{admin-bookings,clients/gallery,dashboard,inbox,post-details,settings/ussd-settings}/`; `app/(tabs)/{bookings,chat,gallery,home,profile/settings}/`; `app/(user)/review/`; also `app/admin/`, `app/announcements/`, `app/auth/`, `app/bts/`.
- `assets/{icons/bts-announcements,images}/`; root `components/`, `constants/`, `contexts/` contain files rather than observed nested folders.
- `landing-page/public/.well-known/`; `landing-page/src/{app,components, hooks,integrations,lib}/`; app routes include `announcement/[id]`, `api/apk/download`, `auth/{callback,confirm,success}`, `bts/[id]`, `gallery/[id]`, `services/[id]`; components include `home/` and `ui/`; integrations include `supabase/`.
- `modules/local-sms-gateway/src/`; `mocks/` has files.
- `photo_access_editor/apps/desktop/{assets/fonts,lib/{models,routing,screens,services,src/rust/api,state,theme,widgets},test,windows/flutter}/` was observed in the truncated tree; deeper inventory not complete.
- `photographer-dashboard/src/{app,components,contexts,lib}/`; observed app routes include `api/{verify-login-token,web-login-verify}`, `dashboard/` and its feature routes. Not all descendants enumerated.
- `split-apps/{admin-app,user-app}/`; both contain parallel Expo/Supabase project structures, and the tree also shows split-level SQL/planning documents. Full descendants not enumerated.
- `supabase/{functions,migrations,templates}/`; individual function and migration names not fully enumerated in this pass.
- `super-admin-dashboard/src/`, `web-onboarding/src/`, `whatsapp-bot/src/` (descendants not fully enumerated).

The GitHub tree response was truncated, so the inventory above is **not a claim that every nested directory in the largest projects has been enumerated**. A complete local filesystem walk or additional paged directory-by-directory review is needed to satisfy literal exhaustive nested enumeration.

## Findings by folder

Severity definitions: **High** = likely material security, deployment, or data risk; **Medium** = reliability, maintainability, or notable user impact; **Low** = cleanup or polish. Line numbers refer to the reviewed `main` snapshot. “No confirmed issue in sample” is not a clean bill of health.

### Root files and project boundary

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Config / deployment | `vercel.json:2-5` runs the Next build from `landing-page`, sets `framework: null`, and sets `outputDirectory` to `landing-page`. This appears inconsistent with Next's generated build output; verify Vercel project root/build/output settings and a clean deployment. The hosting dashboard's configured root is not visible in git. |
| Medium | Structure | `README.md:1-8,181-197` describes only a generic Rork/Expo app and a largely template-era tree; it does not explain the actual collection of web projects, dashboard deployments, split apps, or Supabase setup. |
| Medium | Config | No root `.env.example` appeared in the root inventory. The only observed example is `whatsapp-bot/.env.example`; required app/web/server/EAS variables and public-vs-server-only classification are not centralized. |
| Medium | Structure | Root contains many dated/ad hoc SQL scripts and similarly named troubleshooting/implementation summaries alongside the authoritative Supabase project. Migration source of truth and safe deployment order are unclear; do not run these by filename assumption. |
| Low | Health | `README.md:319-320` contains visible NUL/encoding artifacts and a stray project-name fragment. |
| Medium | Validation | Root `package.json:5-17,90-98` offers lint/test scripts but no visible typecheck/build scripts. Builds, lint and type checking were not run because Phase 1 prohibits installs and this environment is read-only. |

### `.freebuff/`, `.opencode/`, `.vscode/`

| Severity | Area | Finding / evidence |
|---|---|---|
| Low | Structure | `.freebuff/project-id` and `.opencode/agents/engineering-mobile-app-builder.md` are tool-specific metadata/guidance; `.vscode/settings.json` is editor configuration. No application finding confirmed from the inventory. Review whether tool-specific state is intended for all contributors. |

### `__tests__/`

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Health | Test inventory includes auth/signup/admin/gallery/RLS-focused tests, but no execution or test configuration compatibility was verified. Root `package.json:14-16,90-98` configures ESLint/Jest; test coverage does not establish deployed database policy correctness. |
| Low | Structure | `__tests__/specs/` contains task/design/requirements documents as well as tests; consider keeping specifications separate from executable tests. |

### `app/` (root Expo app; sampled)

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Security / OAuth | `app/auth/callback.tsx:133-145,196-206` accepts tokens from route parameters and, on a timeout/abort, proceeds to the home screen despite not verifying a session. The `AbortController` is not passed into the Supabase call. Rework only after an explicit diff review; callback acceptance and fallback routing need security-focused tests. |
| High | Security / deep links | `app/+native-intent.tsx:7-16` routes any incoming path containing `auth` to the callback route and otherwise returns arbitrary paths. `app.config.js:23,61-89` registers the `epix-visuals` scheme and Android intent filters. Route allowlisting and callback parsing should be reviewed together; no external `next` destination should be trusted. |
| Medium | Reliability | `app/auth/callback.tsx:38-49` schedules an overall timeout, but successful/error paths do not cancel every nested timeout/alert timer. `app/auth/callback.tsx:139-147` creates an abort controller whose signal is unused. |
| Medium | Security / diagnostics | `app/auth/callback.tsx:27-35,115-119,135` logs auth-flow details. Tokens themselves are only logged as presence flags in the inspected lines, but deep-link URLs and auth errors must remain redacted across all logging. |
| Medium | i18n / accessibility | Sampled screens contain hard-coded English text, e.g. `app/login.tsx:51-147` and `app/signup.tsx:358-447`. No shared Swahili/English localization setup was identified in the inspected root manifest (`package.json:19-89`). Accessibility semantics and empty/loading states across all screens are not fully assessed. |
| Medium | Maintainability | Root `app/` and `split-apps/admin-app/app`, `split-apps/user-app/app` duplicate substantial route/auth functionality; changes can drift. Share platform-neutral validation, data contracts, and copy where practical, while keeping platform UI/auth callbacks appropriately separated. |
| Low | UX | Error and loading feedback exists in sampled login/callback flows, but user-facing text is English-only; no consistent translated error/empty-state strategy was found. |

### `assets/`, `components/`, `constants/`, `contexts/`, `types/`

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Performance | `assets/` includes raster app icon(s); image sizes and portfolio/gallery asset formats were not measurable from the source listing. `docs/IMAGE_HANDLING.md` is present, but image optimization/lazy-loading behavior was not verified screen-by-screen. |
| Low | Structure | Root `components/`, `constants/`, `contexts/`, `types/` are sensible shared mobile-app layers, but the parallel app copies indicate contracts/components are not yet consistently shared. No exact unused-file/dependency claim can be made without usage analysis. |

### `lib/`

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Security / configuration | `lib/supabase.ts:6-20` falls back to a hard-coded Supabase project URL and anon key. These are client/public credentials rather than a service-role secret, but bundling a fallback defeats environment separation and makes wrong-project deployment possible. The same configuration is duplicated in `app.config.js:6-12`. |
| Medium | Structure | `lib/` is Expo-specific (React Native AsyncStorage and URL polyfill in `lib/supabase.ts:1-4`), so it should not be imported by Next server/client code. Keep shared contracts/helpers in a neutral package rather than sharing this client. |
| Medium | Health | A generated `types/supabase` dependency is imported, but its correspondence to the current root and split database schemas was not verified. |

### `landing-page/` (Next.js public site; sampled)

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Performance | `landing-page/next.config.js:2-6` disables Next image optimization (`unoptimized: true`). Large photography assets may be delivered without responsive optimization; inspect actual gallery/hero media and use appropriately sized formats/loading behavior. |
| Medium | Config / environment | `landing-page/src/integrations/supabase/client.ts:3-6` silently substitutes a placeholder URL/key if env is absent. Fail-fast validation would expose deployment misconfiguration rather than allowing runtime failures. No `.env.example` was seen in this project inventory. |
| Medium | Health | `landing-page/package.json:5-9` defines `lint` as `next lint`; verify against the exact installed Next version and CI invocation. Strict TypeScript is disabled in `landing-page/tsconfig.json:8-11`, reducing detection of broken props and data handling. No build/lint/typecheck was run. |
| Medium | Structure | `landing-page/src/components/` and `src/components/home/` contain parallel-named components (e.g. hero/showcase/CTA); potential duplicates are visible in inventory, but use/import status must be checked before declaring dead code. |
| Medium | i18n / accessibility | No localization framework was identified in `landing-page/package.json:11-38`; representative site route/content is English. Swahili/English parity and accessible labels/keyboard behavior require a full UI pass. |
| Low | Config | `landing-page/next.config.js:6` forces trailing slashes; ensure generated URLs, Vercel redirects and deep links are consistent. `public/.well-known/` contains Apple/Android association documents; domain and app IDs need production verification. |

### `photographer-dashboard/` (Next.js; sampled)

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Security / service-role boundary | `photographer-dashboard/src/lib/supabase.ts:13-25` creates a service-role client. It must remain server-only; no `server-only` guard is present in the inspected file. Audit imports before deployment and ensure the key is only a server environment variable (never `NEXT_PUBLIC_*`). |
| High | Security / login tokens | `photographer-dashboard/src/app/api/verify-login-token/route.ts:17-42` checks and marks one-time tokens used in separate operations, allowing concurrent reuse; the update result is ignored. Lines `45-55` generate a magic link but do not use/check the result and return only `user_id`, so the route's actual authentication guarantee is unclear. |
| High | Security / bearer API | `photographer-dashboard/src/app/api/web-login-verify/route.ts:4-26` returns request status, OTP flag and admin ID to anyone presenting a query-string token; `:29-71` uses the service client and accepts JSON without schema/rate/size validation. Treat the token as a secret bearer credential, avoid URL leakage, validate transitions and add rate limiting/atomic updates. |
| Medium | Health / error handling | `photographer-dashboard/src/app/dashboard/layout.tsx:56-105` runs asynchronous profile/client/support queries without an outer catch/finally. A thrown failure can leave the layout in loading state; returned query errors are mostly ignored. |
| Medium | Performance | `photographer-dashboard/src/app/dashboard/layout.tsx:88-97` fetches all client IDs before counting messages. This can scale poorly for large accounts; use a constrained query/RPC or relation-aware count and verify indexes. |
| Medium | Config / i18n | `photographer-dashboard/next.config.js:1-4` has only strict mode. `package.json:5-9` uses `next lint`; localization is not listed in this package manifest, while layout labels/date are hardcoded English (`src/app/dashboard/layout.tsx:28-43,202-208`). |
| Medium | RLS | Dashboard code uses user-scoped Supabase calls and a service client for API routes. The deployed RLS state cannot be inferred from this frontend alone; compare deployed policies with migrations before relying on client-side route guards. |

### `super-admin-dashboard/` (Next.js; manifest/config sampled)

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Health / lint | `super-admin-dashboard/package.json:5-9` declares `next lint`; check actual command compatibility and add a separate typecheck/CI gate. No build/lint was run. |
| Medium | Structure / shared code | Separate app has its own Next/Supabase dependency set (`package.json:11-27`), while root and photographer dashboard repeat Supabase integration. Share typed contracts/client conventions, never service-role credentials. |
| Medium | Config / security | `next.config.js` and app routes were not read in this sample. No claims are made about route protection, RLS or unused dependencies in this app. |

### `web-onboarding/`, `web-landing/`, `whatsapp-bot/`

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Structure | `web-landing/join.html` is a standalone HTML artifact alongside the Next landing page and `web-onboarding/`; establish whether these are active deployments or legacy paths to avoid split-brain links/content. |
| Medium | Config / security | `web-onboarding/` has an independent Next manifest/config and nested `src/`; only inventory/config presence was checked. Route auth, secret exposure, env example, lint/build/type errors and i18n are **not assessed**. |
| Low | Config | `whatsapp-bot/.env.example` exists, unlike a unified root app example. `whatsapp-bot/src/` and package contents were not inspected; no bot security or runtime-health conclusion is made. |

### `scripts/`, `modules/`, `mocks/`, `services/`

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Security / admin provisioning | `scripts/create_admin.js:14-16,57-59,83-100,112-147` accepts a service-role key and has a hard-coded default admin password, updates existing admin credentials/metadata, and prints the password. The literal is intentionally not repeated here. Restrict/retire this script, remove unsafe defaults/output, and rotate any credentials that may have been used. Equivalent copies are present under both split apps (`split-apps/admin-app/scripts/create_admin.js` and `split-apps/user-app/scripts/create_admin.js`). |
| Medium | Structure | `modules/local-sms-gateway/` is a local native module, while `services/` and the separate `whatsapp-bot/` provide other service boundaries. The production/runtime ownership and platform support for each need documentation. |
| Low | Health | `mocks/` contains mock data and a custom Jimp mock; actual test usage and whether it masks production behavior were not checked. `services/` was not exhaustively sampled. |

### `split-apps/` (admin and user projects; sampled)

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Structure / database operations | `split-apps/admin-app/supabase/schema.sql` and `split-apps/user-app/supabase/schema.sql` are byte-identical copies of the root schema in the sampled output, while their `config.toml` files each use the same template project ID. This is a significant source-of-truth/environment ambiguity; verify intended project mapping before any database push. |
| High | Security / configuration | `split-apps/admin-app/app.config.js:6-12,81-89` and `split-apps/user-app/app.config.js:6-12,170-178` embed Supabase URL/anon-key fallbacks into Expo config. Anon keys are public by design, not service keys, but hardcoding encourages cross-environment mistakes and duplicate values. Never place service-role credentials here. |
| High | Security / admin tooling | Both split apps contain the same provisioning script with the unsafe default credential behavior noted under `scripts/` (same line range). |
| High | Deep-link safety | `split-apps/user-app/app/+native-intent.tsx:10-44,75-107` hand-builds route query strings from incoming link paths. It rewrites `code=` using string replacement and interpolates path segments without URL parsing/encoding/strict identifier validation. `split-apps/user-app/app.config.js:23,64-137` registers custom and universal links. Validate destinations/parameters and test malformed links. |
| High | OAuth callback | The inspected split callback duplicates the root callback behavior: `split-apps/user-app/app/auth/callback.tsx:133-145,196-206` and admin equivalent accept route token params and fall through to a route after session setup timeout. Admin and user routes differ, increasing drift risk. |
| Medium | Config | `split-apps/admin-app/app.config.js:61-75` and `split-apps/user-app/app.config.js:61-77` use different intent-filter conventions. Validate generated Android manifests and ensure redirect allowlists match exact registered schemes/hosts. |
| Medium | Health / shared code | The same full auth callback, schema, and provisioning script appear in root and split subprojects; bug fixes can diverge. Centralize only platform-neutral logic/contracts, and retain separate app-specific navigation. |
| Medium | i18n / UX | Mobile code sampled in both app copies is English-first. No verified Swahili locale catalogs or language-selection flow were found. Full screen-by-screen loading/empty/accessibility checks remain outstanding. |

### `supabase/` and SQL assets (schema sampled; migrations/functions not exhaustive)

| Severity | Area | Finding / evidence |
|---|---|---|
| High | Security / storage | `supabase/schema.sql:417-434` describes storage policies as “conceptual” comments rather than executable policies. The root schema therefore does not prove that private clean-photo objects are protected. Confirm actual `storage.objects` policies and bucket visibility in the deployed project, especially paid/unlocked clean assets. |
| High | Security / RLS consistency | `supabase/schema.sql:6-42` enables RLS on `user_profiles`, but the self-update policy (`:40-42`) checks row ownership only and does not constrain writable columns; clients may be able to alter role/security-related fields unless grants/column restrictions or a safer policy prevent it. Verify deployed privileges and migrations. |
| High | Security / role model | `supabase/schema.sql:25-33` authorizes broad profile reads based on JWT `user_metadata` as a fallback. User metadata is user-editable in common Supabase flows; use trusted claims (e.g. app metadata) and verify server-side role assignment. The initial table check at `:8` permits only `admin`/`client`, while policy mentions `super_admin`, indicating model/schema drift. |
| Medium | RLS coverage | RLS is enabled for the tables shown in `supabase/schema.sql`, with table-specific policies, but this is an initial schema and contains no executable storage policy set (`:417-434`). Many functions/migrations and real deployed policies were not reviewed, so missing RLS elsewhere is **not established**. |
| Medium | Documentation drift | `supabase/README.md:10-12,41-52,60-69` says root `schema.sql` and named Edge Functions are the deployment source, while the observed actual schema is `supabase/schema.sql`; reconcile the commands, paths and deployed migration history. |
| Medium | Config | `supabase/config.toml:5,65-73,148-150,163-172` retains template project ID, disables network restrictions while allowing all CIDRs, and uses local-only auth URLs. Appropriate for local development only; production auth redirect allowlists and database network policy are configured elsewhere and must be checked. |
| Medium | Config / auth | `supabase/config.toml:196-234` enables email confirmation and points to custom templates. Confirm every referenced file exists and test both email confirmation and Google OAuth callbacks on web/mobile. |
| Low | Structure | Root has several stand-alone SQL diagnostics/fixes in addition to `supabase/migrations/`; name and document one canonical migration process, and mark destructive/manual scripts clearly. |

### `photo_access_editor/` (Flutter + Rust; sampled only)

| Severity | Area | Finding / evidence |
|---|---|---|
| Medium | Structure / scope | `photo_access_editor/README.md:1-3,44-88` describes a separate desktop product, not the web/mobile photography platform. Keep it explicitly isolated in deployment/build documentation. The observed `apps/desktop/lib/` includes screens/services and generated Rust bridge files; the repository tree is very large and was sampled rather than fully reviewed. |
| Medium | Health | `photo_access_editor/README.md:112-135` marks bridge integration, import, thumbnail generation and GPU rendering as incomplete. This is documentation-level status, not a verified build failure. Flutter analyzer, Rust tests/build and dependency checks were not run. |
| Medium | Performance / accessibility | Large-image/raw workflows are performance-sensitive; no profiling, image-size inspection or accessibility review was done. Avoid making performance claims from file names alone. |

## Top 10 prioritized fixes

| Priority | Severity | Fix | Evidence |
|---:|---|---|---|
| 1 | High | Remove unsafe hard-coded admin provisioning defaults and password output; rotate credentials if the script was used; restrict all service-role use to protected server/operator environments. | `scripts/create_admin.js:57-59,83-100,112-147`; split copies |
| 2 | High | Audit and tighten profile role/column update policy; do not use user-editable metadata to grant admin read privileges. | `supabase/schema.sql:25-42` |
| 3 | High | Verify live storage bucket visibility and executable RLS policies for clean photos; block unauthenticated/object-path access unless explicitly intended. | `supabase/schema.sql:417-434` |
| 4 | High | Fix OAuth callback timeout behavior: never route into an authenticated area unless session verification succeeds; ensure cancellation and safe error handling. | `app/auth/callback.tsx:139-165,196-206`; split copies |
| 5 | High | Harden `+native-intent` link parsing: exact scheme/path allowlist, URL parser, encoded/validated IDs and parameters, no arbitrary route forwarding. | root `app/+native-intent.tsx:7-16`; user split `app/+native-intent.tsx:10-44,75-107` |
| 6 | High | Review service-role API routes for bearer-token leakage, atomic single-use token consumption, expiry, input validation, rate limiting, and error handling. | `photographer-dashboard/src/app/api/verify-login-token/route.ts:17-55`; `web-login-verify/route.ts:4-26,29-71` |
| 7 | High | Verify Vercel project root, framework detection, build command and output directory with a clean deploy; current JSON appears inconsistent with Next output. | `vercel.json:2-5` |
| 8 | High | Establish one authoritative Supabase project/schema/migration source; resolve duplicated schemas and template IDs before any push. | `supabase/config.toml:5`; split configs; duplicate schema paths |
| 9 | Medium | Add a root/app-specific `.env.example` and fail-fast env validation; document client-public vs server-only values without adding secrets. | Root inventory; `landing-page/src/integrations/supabase/client.ts:3-6`; `lib/supabase.ts:6-14` |
| 10 | Medium | Add Swahili/English localization foundations and translated loading/error/empty states, starting with login/signup and core public/admin flows. | `app/login.tsx`, `app/signup.tsx`; dashboard labels in `photographer-dashboard/src/app/dashboard/layout.tsx:28-43,202-208` |

## Verification still required

- Full recursive folder/file inventory, especially all routes, migrations, Edge Functions, and subfolders in `photo_access_editor/` and `split-apps/`.
- Static analysis and test runs (build, lint, typecheck, unit/integration tests), which were not run in this read-only/no-install pass.
- Live Vercel project root/build configuration; production Supabase RLS/storage policies, OAuth redirect allowlists, environment variable scopes, and actual deployed schema.
- Screen-by-screen imports/dead-code/dependency usage, image dimensions/weight, lazy loading, re-render profiling, accessibility, and translation coverage.
