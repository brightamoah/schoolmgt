# Phase 2 — Foundation Status

> **Status:** In progress · **Owner:** Platform Engineering · **Updated:** 2026-12-29
>
> This is the working checklist for the walking skeleton. A checked item has code, CI or runtime
> evidence; it is not "planned". For the full product surface, see the
> [master action checklist](action-checklist.md), which must agree with this file.

## 1. Completed

| Item                           | Evidence                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pnpm + Turborepo workspace     | Root `pnpm-workspace.yaml` (`apps/*`, `services/*`, `packages/*`), `turbo.json`                                                                                          |
| Nuxt portal                    | `apps/portal/`: auth pages, admin mail settings, i18n (en/fr/es), Nuxt UI                                                                                                |
| Root strict TypeScript base    | `tsconfig.base.json`; `pnpm typecheck`                                                                                                                                    |
| Shared packages                | `@athena/contracts`, `@athena/platform`, `@athena/domain-kit`, `@athena/database`; tests under `test/`                                                                   |
| Eight service Workers + portal | `tenant`, `identity`, `academic`, `notification`, `translation` do the work; `gateway`, `authorization` and `audit` only answer health checks; plus `apps/portal` |
| Health + metadata routes       | `/health`, `/` on every service; `/api/v1/health` on gateway                                                                                                              |
| Security headers               | Services: middleware; portal: `routeRules` (`nosniff`, `DENY` framing, `strict-origin-when-cross-origin`, `permissions-policy`)                                            |
| Internal service auth (ph. 1)  | `x-athena-internal-token` on every `/internal/**` route, constant-time; `workers_dev`/`preview_urls` off ([ADR-0013](../../adr/0013-internal-service-authentication.md))   |
| OpenAPI in dev only            | `openAPI.production: false` in every service; `/openapi.json` + `/docs` only under `nitro dev`; `pnpm apis` lists local URLs                                             |
| Drizzle v1 RC + MCP            | `@athena/database`, schema by entity, migrations, `db:doctor`, `db:mcp`; see [Drizzle guide](../../architecture/data/drizzle-and-migrations.md)                                        |
| RLS                            | Migration `20261220151523_tenant_rls_and_locale`: started with memberships, sessions, auth_tokens and mail_settings, and is now forced on every table that belongs to a school; `withTenant`; CI asserts zero rows without context |
| Self-hosted auth               | Signup (uniform), verify email, resend, login, logout, forgot/reset, change password; PBKDF2 (10k on the Free plan, 100k for production); hashed single-use tokens                                                |
| Session re-validation          | Portal `01.session.ts` checks identity on every request (30 s cache); live role applied; `replaceUserSession` on login                                                    |
| Working offline | Registers, assessments, marks, the week's timetable, learners with their classes, and payments with reserved receipt numbers; every change is applied once through `academic.applied_changes` ([ADR-0014](../../adr/0014-offline-first.md)) |
| Rate limiting                  | `AUTH_RATE_LIMITER` per IP + per subject on all auth endpoints and admin mail test; fail closed outside dev                                                               |
| Domain tenant resolution       | Verified domains of open tenants only; 60 s host cache; session tenant mismatch is cleared                                                                                |
| Tenant SMTP + default SMTP     | Admin mail settings with test send; host/port rules; AES-256-GCM with HKDF + AAD + key versions                                                                           |
| School setup foundation        | Institutions + campuses (tenant), `academic-service` (years, periods, levels, programmes, subjects, classes, class teachers), people + invitations (identity), permission catalogue, portal Academics/People/Settings › Schools pages, setup checklist; migration `20261221124943_setup_foundation` (RLS forced on all 10 new tables) |
| Education systems              | Ghana (GES), Nigeria, British, American, IB, francophone and custom systems; stages a school runs (creche → SHS, sixth form, tertiary, TVET); editable level names, codes and end-of-stage exams (BECE, WASSCE…); Ghana SHS programme suggestions; school-chosen wording (Class/Grade/Form/Year, Stream/Section/Arm…); ownership, day/boarding, gender, registration number, district; migration `20261222001137_school_systems` |
| Learners, guardians, enrolment | Built: `student` schema (learners, guardians, learner_guardians, enrolments, houses, admission_counters; RLS forced) served by `academic-service` under `/internal/v1/student/**` until a dedicated student-service exists; portal Learners list/profile, class rosters, Academics › Houses; `learners.view` / `learners.manage` permissions; migration `20261222002814_learners` |
| Getting schools live | Setting up a whole school from one Excel file (school, calendar, levels, subjects, classes, staff, learners) or one list at a time; learner and guardian import from `.xlsx`, CSV or pasted cells that also updates known learners, Excel export, moving classes to the next year (promote, repeat, graduate, copy classes) and printing a class's report cards; no migration needed |
| Attendance (class registers)   | Built: `attendance` schema (registers, records, corrections, settings, absence requests; RLS forced) served by `academic-service` under `/internal/v1/attendance/**`; daily or morning/afternoon registers, school-time-zone dates, edit window, version-checked saves, reasoned corrections, class and learner reports, CSV export; `attendance.take` / `.view` / `.manage`; migration `20261222142237_attendance` |
| Assessment and report cards | Built: `assessment` schema (11 tables, RLS forced) under `/internal/v1/assessment/**`; grading presets, weighted components, mark sheets, published term results, printable report cards; migration `20261222165240_assessment` |
| Roles and permissions | Default roles a school can change, plus its own roles; several per person; nobody can give access they lack; migration `20261223014856_custom_roles` |
| Subject teachers | Marks limited to the teacher's subject and class; migration `20261223015746_subject_teachers` |
| Fees and billing | `billing` schema (11 tables, RLS forced): fee setup, bulk invoices, payments, receipts, discounts, reversals; migration `20261223020223_billing` |
| Nitro v3 and Nuxt 5 behaviour | All eight services and the portal run on Nitro v3 / h3 v2; the portal is Nuxt 4.7 with `compatibilityVersion: 5`. The built portal Worker was run locally against the services |
| Admissions | `admissions` schema (6 tables, RLS forced): intakes, public form, private tracking link, offers, enrolment; migration `20261223022304_admissions` |
| Sign-in safety | Pause after wrong passwords, compulsory two-step sign-in per school, optional Turnstile, content security policy with a nonce, HSTS in production, checked mail server addresses; migration `20261227142757_safety_communication_absences` |
| Talking to families | Announcements (app and email), absence requests with approval, absence alerts, fee reminders; same migration |
| Marks import, closed days | Marks from Excel, CSV or pasted cells; registers close on holidays and between terms |
| People per school | Members belong to one or more schools of an account; the services and a second database policy (`school_scope`, migration `20261230183235_school_scope`) hide the others. School menu in the header, and a summary of all schools for tenant administrators. The policies have not been run against a real PostgreSQL yet |
| School access | System owners suspend and reopen schools; within a minute nobody can open a suspended one |
| Phones | Tables become cards, tabs become lists, the menu covers about three quarters of the screen |
| Family access | Guardians and learners see their own published results, attendance and fees; migration `20261223023325_family_access` |
| UUIDv7                         | `uuidv7()` DB default; `uuidV7Schema` rejects v4                                                                                                                          |
| CI                             | `.github/workflows/ci.yml`: i18n check, lint, typecheck, test, build, Wrangler dry-run (gateway, identity, tenant, academic, notification, translation, portal), Postgres 18 RLS job |
| Deployment | `.github/workflows/deploy.yml` deploys staging after CI, with migrations and a site check. Staging runs on `athena-staging.kayanest.app`; production is not set up |
| Hyperdrive on staging | Bindings in `wrangler.jsonc` of tenant, identity, academic and notification; production still has placeholders |
| Mail queue | Saved emails, Cloudflare Queue with retries, sent emails list; sign-in emails use it too |
| Own numbering | Admission, application, invoice and receipt numbers in the school’s format; a staff ID format can be set but is not used yet |

## 2. Verification commands

```bash
pnpm install
pnpm i18n:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm db:migrate && pnpm db:doctor
pnpm apis

cd services/gateway && pnpm exec wrangler deploy --dry-run --outdir .wrangler-dry
cd apps/portal && pnpm exec wrangler deploy --dry-run --outdir .wrangler-dry
```

**Before running this code on a database:** apply every migration with `pnpm db:migrate` (owner role),
grant `athena_app` its schemas and use it in every service `.env`. Sign-in reads the new role tables,
so it fails until the migrations are applied.

## 3. Next increments

| #   | Increment                                 | Exit criteria                                                                                                     |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1 | Production environment | Database, Hyperdrive, secrets, own domain, paid plan with full-strength password hashing |
| 2   | Tenant provisioning                       | Built: a separate owner console (own accounts, address and team), school requests with approval, creating, suspending and reopening schools; audited. Left: closing a school for good |
| 3 | Identity hardening | Self-signup role decision, faster session revocation; auth events are audited |
| 4   | Authorization PDP                         | Permission catalog; Cedar/ReBAC decision endpoint; deny-by-default tests                                          |
| 5   | Internal auth phase 2                     | Dual-token rotation, then per-caller signed tokens ([ADR-0013](../../adr/0013-internal-service-authentication.md)); gateway bindings with timeout/circuit breaker |
| 6   | Audit pipeline                            | Outbox → Queue → audit sink; hash chain; tamper-evident archive path                                              |
| 7   | Async notification                        | Built: saved emails, Cloudflare Queue with retries, a workflow for announcements, a sent emails list, DNS private-range check for SMTP hosts. Left: SPF/DKIM verification for tenant From domains |
| 8   | Terraform + preview environments          | Cloudflare account resources, preview Worker names, branch database, cleanup                                      |

## 4. Decisions blocking the next increment

| Decision                                                          | Owner              | Needed for  |
| ----------------------------------------------------------------- | ------------------ | ----------- |
| Launch region / cell topology | CTO | Production |
| Self-signup role selection (learner/guardian) vs "no self-claim"  | Product + Security | Increment 3 |
| Password hashing long term (PBKDF2 100k vs Argon2id WASM)         | Security           | Increment 3 |

## 5. Not yet implemented / known limitations

- Production environment; staging is the only hosted one.
- Password hashing runs at 10,000 rounds because of the Free plan; 100,000 before real data.
- Turnstile: production needs its own widget, and the secret has to be saved on each Worker that uses it.
- SPF/DKIM verification of tenant From domains.
- Internal token rotation tooling (dual-token window); per-caller signed service tokens.
- Session/token invalidation after a point-in-time restore is a manual runbook step, not automated.
- Session revocation and role changes take effect within ≤ 30 s (per-isolate cache); tenant suspension within ≤ 60 s.
- Roles apply to the whole tenant, not to one school of it (feature roadmap, stage 1). There is no policy engine.
- Gateway service bindings are declared but not called.
- No monitoring, alerts or practised restore. CI has no browser tests and no full sign-in test on a seeded database.

Missing product features are in the [feature roadmap](../roadmap/feature-roadmap.md).
