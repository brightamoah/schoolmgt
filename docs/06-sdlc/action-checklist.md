# Master Action Checklist

> **Status:** Living · **Owner:** Product & Engineering · **Updated:** 2026-12-20
>
> Every action the platform must support, grouped by module. **Status is implementation status**, not
> whether the action is specified — every action below has a written requirement or design in
> [`docs/`](../README.md). Update this file in the same PR that changes an action's status.

## Status legend

| Symbol | Meaning                                                                              |
| ------ | ------------------------------------------------------------------------------------ |
| ✅     | **Done** — implemented and verified by code, test, build or runtime check            |
| 🟡     | **Partial** — scaffold, static prototype or declared contract; not usable end-to-end |
| ⬜     | **Not started** — no implementation yet                                              |
| 🔒     | **Blocked** — needs a decision, credential or external dependency                    |

## Current position

| Phase            | Status | Evidence / gap                                                                                                              |
| ---------------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| 0 — Discovery    | ✅     | Vision, personas, requirements, risks, cost, capability map                                                                 |
| 1 — Architecture | ✅     | System architecture, service catalog, data model, security, ADRs                                                            |
| 2 — Foundation   | 🟡     | Monorepo, portal, 7 service Workers + portal, Postgres + RLS, self-hosted auth, tenant resolution, tenant mail, CI; no business API yet |
| 3 — Core MVP     | ⬜     | Admissions, enrolment, attendance, assessment, billing/payments                                                             |
| 4 — Expansion    | ⬜     | Scheduling, HR/payroll, LMS, library, transport, hostel, health, comms                                                      |
| 5 — Hardening    | ⬜     | Pen test, load, DR, accessibility audit, SOC 2 readiness                                                                    |
| 6 — Pilot & UAT  | ⬜     | Pilot institutions, migration, UAT, hypercare                                                                               |
| 7 — GA & operate | ⬜     | Wave rollout, SLOs, support scale, cost optimisation                                                                        |

### What is actually running today

| Capability                      | Status | Evidence                                                                 |
| ------------------------------- | ------ | ------------------------------------------------------------------------ |
| Monorepo + Turborepo            | ✅     | `apps/*`, `services/*`, `packages/*`; `pnpm typecheck/test/build` in CI                        |
| Nuxt portal                     | 🟡     | Auth pages, admin mail settings, i18n en/fr/es; security headers; localised API errors         |
| Seven service Workers + portal  | 🟡     | gateway, tenant, identity, notification, translation (+ authorization, audit skeletons)       |
| Shared packages                 | ✅     | `contracts`, `platform`, `domain-kit`, `database`; tests under `test/`                         |
| Generated OpenAPI + Swagger UI  | ✅     | `nitro dev` only; never served in production (`openAPI.production: false`)                     |
| Drizzle v1 RC + migration + MCP | ✅     | Schema by entity, migrations, `db:doctor`, `withTenant`, guarded seed                          |
| Self-hosted auth flows          | 🟡     | Signup/verify/resend/login/logout/forgot/reset/change implemented; no MFA, audit, lockout     |
| Tenant resolution by host       | 🟡     | Verified domains of open tenants; 60 s cache; not yet on Hyperdrive                            |
| Domain-scoped sessions          | 🟡     | Host-only cookie, 8 h, re-validated every request (30 s cache), live role                      |
| Internal service auth           | 🟡     | Phase 1 shared token + binding-only reachability; phase 2 signed tokens pending (ADR-0013)    |
| Auth rate limiting              | 🟡     | `AUTH_RATE_LIMITER` per IP + subject; no Turnstile/lockout                                     |
| UUIDv7                          | ✅     | DB default `uuidv7()`; Zod `uuidV7Schema`                                                       |
| Nuxt auto-imports               | ✅     | `imports.autoImport = true`                                                                     |
| CI                              | ✅     | i18n check, lint, typecheck, test, build, Wrangler dry-run, Postgres 18 RLS job                |
| PostgreSQL / Hyperdrive / RLS   | 🟡     | RLS migration + doctor + CI; Hyperdrive not configured; dev DB migration pending              |
| Authorization PDP / Cedar       | ⬜     | No decisions yet; role from membership only                                                    |
| Tenant provisioning             | ⬜     | Seed only                                                                                       |
| Audit outbox / Queue            | ⬜     | No audit pipeline; no auth audit events                                                         |
| Terraform / preview envs        | ⬜     | Not created                                                                                     |
| Observability / SLOs / DR       | ⬜     | Not created                                                                                     |
| E2E / load / security tests     | ⬜     | Not created                                                                                     |

**Not yet implemented (security-relevant):** audit events for auth actions, MFA, Turnstile/CAPTCHA,
account lockout/backoff beyond rate limits, Hyperdrive binding config, SPF/DKIM checks for tenant
From domains, DNS-rebinding/private-IP checks for SMTP hosts, Argon2id, internal token rotation
tooling, automated session/token invalidation after a PITR restore.

**Local blockers:** `pnpm db:migrate` must still be applied to the dev database (RLS + locale enum);
`pnpm i18n:check` fails until `pnpm i18n:sync` runs with valid Azure Translator credentials.

**Current phase:** Phase 2 — Foundation. Auth and tenancy foundations are implemented; the next gates
are Hyperdrive + app role in every environment and a tenant provisioning slice. See
[Phase 2 status](phase-2-status.md).

---

## 1. Public site, access and identity

| Action                                    | Persona            | Status | Notes                                                                         |
| ----------------------------------------- | ------------------ | ------ | ----------------------------------------------------------------------------- |
| View public institution/programme pages   | Visitor            | 🟡     | Static Nuxt prototype; no tenant-aware content                                |
| Start an application from the public site | Prospective family | ⬜     | No admissions module                                                          |
| Sign up / accept an invitation            | New user           | 🟡     | Self-signup with uniform response + verification; invitations not built; role self-selection pending decision |
| Log in with email/password                | All                | 🟡     | Implemented (verified email, open tenant, active membership, rate-limited); no MFA/audit |
| Log out                                   | All                | 🟡     | Clears `nuxt-auth-utils` cookie and revokes the session row                   |
| Resolve tenant from the request host      | Platform           | 🟡     | Verified domains of open tenants; 60 s cache; Hyperdrive pending              |
| Log in with school SSO (SAML/OIDC)        | Staff/learner      | ⬜     | Optional enterprise federation; self-hosted login is primary                  |
| Enrol MFA (passkey/TOTP)                  | All                | ⬜     | No MFA                                                                        |
| Reset password / recover account          | All                | 🟡     | Forgot/reset/change implemented; revokes sessions in all tenants; no audit    |
| Switch tenant/institution                 | Multi-tenant user  | ⬜     | No session/tenant context                                                     |
| Update own profile                        | All                | ⬜     | No profile service API                                                        |
| Invite user / resend invite / revoke      | Admin              | ⬜     | No identity API                                                               |
| Assign/remove roles and scopes            | Admin              | ⬜     | No authorization API                                                          |
| Delegate administration to a head teacher | Tenant admin       | ⬜     | No scoped roles                                                               |
| Provision/deprovision users via SCIM      | IT admin           | ⬜     | Optional enterprise SCIM; not implemented                                     |
| Create/rotate/revoke API keys             | Integrator         | ⬜     | No API keys                                                                   |
| Use Drizzle v1 RC + MCP                   | Engineer           | ✅     | `@athena/database`, generated migration, `opencode.json` MCP                  |
| Apply migration + seed local Postgres     | Engineer           | 🟡     | Works (CI Postgres 18); latest migration not yet applied to Neon dev DB       |
| Break-glass support access                | Platform operator  | ⬜     | No flow                                                                       |
| Revoke sessions/devices                   | Admin/user         | 🟡     | Logout + password change/reset revoke; no device list/admin UI                |
| View/export audit trail                   | Auditor/admin      | ⬜     | No audit service                                                              |
| Health check                              | Platform           | ✅     | `/health` on all services; gateway `/api/v1/health`                           |
| View generated API docs                   | Developer          | ✅     | `/openapi.json` and `/docs` under `nitro dev` only                            |

## 2. Tenant and institution setup

| Action                                           | Persona           | Status | Notes                        |
| ------------------------------------------------ | ----------------- | ------ | ---------------------------- |
| Create a tenant (provision)                      | Platform operator | ⬜     | No provisioning workflow     |
| Configure plan, entitlements and region          | Platform operator | ⬜     | No tenant API                |
| Create an institution (school/college/campus)    | Tenant admin      | ⬜     | No tenant API                |
| Create a campus and address                      | Tenant admin      | ⬜     | No data layer                |
| Configure timezone, currency, locale             | Tenant admin      | ⬜     | No settings API              |
| Brand the portal (logo/colours/domain)           | Tenant admin      | ⬜     | No branding config           |
| Map a custom domain + TLS                        | Tenant admin      | ⬜     | No Cloudflare for SaaS setup |
| Configure institution type (creche → university) | Tenant admin      | ⬜     | No academic API              |
| Configure academic year and terms                | Registrar         | ⬜     | No academic API              |
| Configure levels/age bands                       | Registrar         | ⬜     | No academic API              |
| Create programmes                                | Registrar         | ⬜     | No academic API              |
| Create courses/subjects with credits             | Registrar         | ⬜     | No academic API              |
| Version a curriculum/framework                   | Academic lead     | ⬜     | No curriculum API            |
| Create sections/classes with capacity            | Registrar         | ⬜     | No academic API              |
| Assign teachers to sections                      | Registrar         | ⬜     | No academic API              |
| Create rooms and resources                       | Operations        | ⬜     | No academic API              |
| Configure grading schemes                        | Academic lead     | ⬜     | No assessment API            |
| Configure calendar/holidays                      | Registrar         | ⬜     | No calendar API              |
| Bulk import institution setup                    | Tenant admin      | ⬜     | No import tooling            |
| Roll over to a new academic year                 | Registrar         | ⬜     | No rollover workflow         |

## 3. Admissions

| Action                                     | Persona            | Status | Notes                   |
| ------------------------------------------ | ------------------ | ------ | ----------------------- |
| Open/close an intake                       | Admissions officer | ⬜     | No admissions API       |
| Publish an application form                | Admissions officer | ⬜     | No form builder         |
| Save an application draft                  | Applicant          | ⬜     | No public apply flow    |
| Upload application documents               | Applicant          | ⬜     | No document service API |
| Pay an application fee                     | Applicant          | ⬜     | No payments             |
| Submit an application                      | Applicant          | ⬜     | No admissions API       |
| Track application status                   | Applicant          | ⬜     | No portal               |
| Review/score an application                | Admissions officer | ⬜     | No review workflow      |
| Detect duplicate applicants                | Admissions officer | ⬜     | No matching service     |
| Waitlist an applicant                      | Admissions officer | ⬜     | No admissions API       |
| Issue an offer                             | Admissions officer | ⬜     | No offer workflow       |
| Accept an offer / pay deposit              | Applicant          | ⬜     | No payments/offers      |
| Decline or let an offer expire             | Applicant/system   | ⬜     | No expiry workflow      |
| Convert an accepted applicant to a learner | Registrar          | ⬜     | No conversion saga      |
| Bulk import/export applications            | Admissions officer | ⬜     | No import tooling       |

## 4. Student records, guardians and enrolment

| Action                                 | Persona            | Status | Notes                   |
| -------------------------------------- | ------------------ | ------ | ----------------------- |
| Create a learner record                | Registrar          | ⬜     | No student API          |
| Edit learner profile                   | Registrar          | ⬜     | No student API          |
| Generate/assign a student number       | Registrar          | ⬜     | No sequence/id policy   |
| Link a guardian to a learner           | Registrar          | ⬜     | No student API          |
| Verify guardian relationship           | Registrar          | ⬜     | No verification flow    |
| Invite guardian to the portal          | Registrar          | ⬜     | No identity/portal flow |
| Manage authorised pick-up persons      | Guardian/registrar | ⬜     | No student API          |
| Record consent (medical, media, trips) | Guardian           | ⬜     | No consent API          |
| Create/manage a support plan/IEP       | SEN lead           | ⬜     | No student API          |
| Change learner status                  | Registrar          | ⬜     | No student API          |
| Enrol a learner in a section/term      | Registrar          | ⬜     | No enrolment API        |
| Bulk enrol a cohort                    | Registrar          | ⬜     | No import/enrolment API |
| Enforce section capacity               | Registrar          | ⬜     | No seat reservation     |
| Transfer a learner between sections    | Registrar          | ⬜     | No enrolment lifecycle  |
| Withdraw a learner                     | Registrar          | ⬜     | No enrolment lifecycle  |
| Move a learner to alumni               | Registrar          | ⬜     | No status workflow      |
| Search learner records                 | Staff              | ⬜     | No search               |
| Export learner records                 | Admin              | ⬜     | No export/audit         |

## 5. Scheduling and timetabling

| Action                               | Persona          | Status | Notes                   |
| ------------------------------------ | ---------------- | ------ | ----------------------- |
| Define periods/day structure         | Registrar        | ⬜     | No scheduling API       |
| Generate a timetable                 | Scheduler        | ⬜     | No generator            |
| Manually edit and validate timetable | Scheduler        | ⬜     | No conflict engine      |
| Detect teacher/room/learner clashes  | Scheduler        | ⬜     | No constraints engine   |
| Publish a timetable                  | Scheduler        | ⬜     | No publication workflow |
| View timetable by learner            | Learner/guardian | ⬜     | No portal/data          |
| View timetable by teacher            | Teacher          | ⬜     | No portal/data          |
| View timetable by room               | Operations       | ⬜     | No portal/data          |
| Record a substitution                | Scheduler        | ⬜     | No scheduling API       |
| Schedule exams and rooms             | Exams officer    | ⬜     | No exam scheduling      |
| Assign invigilators                  | Exams officer    | ⬜     | No exam scheduling      |

## 6. Attendance

| Action                            | Persona           | Status | Notes                    |
| --------------------------------- | ----------------- | ------ | ------------------------ |
| Open a register (daily/period)    | Teacher           | ⬜     | No attendance API        |
| Mark attendance online            | Teacher           | ⬜     | No attendance API        |
| Mark attendance offline           | Teacher           | ⬜     | No PWA/offline queue     |
| Sync offline records exactly once | Teacher           | ⬜     | No idempotent sync       |
| Correct an attendance record      | Teacher/registrar | ⬜     | No correction workflow   |
| Submit an absence request         | Guardian          | ⬜     | No portal/API            |
| Approve/reject an absence         | Registrar         | ⬜     | No workflow              |
| Configure absence thresholds      | Admin             | ⬜     | No policy config         |
| Send absence alerts to guardians  | System            | ⬜     | No notification pipeline |
| Record staff clock-in/out         | Staff             | ⬜     | No staff attendance      |
| View attendance summaries         | Staff/guardian    | ⬜     | No reporting             |
| Export attendance reports         | Admin             | ⬜     | No reporting/export      |

## 7. Assessment, report cards and transcripts

| Action                            | Persona       | Status | Notes                       |
| --------------------------------- | ------------- | ------ | --------------------------- |
| Configure a grading scheme        | Academic lead | ⬜     | No assessment API           |
| Configure GPA/competency rules    | Academic lead | ⬜     | No assessment API           |
| Create an assessment              | Teacher       | ⬜     | No assessment API           |
| Enter marks individually          | Teacher       | ⬜     | No assessment API           |
| Bulk import marks                 | Teacher       | ⬜     | No import tooling           |
| Score with a rubric               | Teacher       | ⬜     | No rubric support           |
| Submit marks for moderation       | Teacher       | ⬜     | No moderation workflow      |
| Moderate marks                    | Moderator     | ⬜     | No moderation workflow      |
| Approve results at exam board     | Exams officer | ⬜     | No exam board workflow      |
| Publish results                   | Exams officer | ⬜     | No publication/immutability |
| Generate report cards             | Registrar     | ⬜     | No report card workflow     |
| Issue transcripts                 | Registrar     | ⬜     | No transcript workflow      |
| Verify a transcript               | Third party   | ⬜     | No verification endpoint    |
| Reissue/amend a transcript        | Registrar     | ⬜     | No versioning               |
| Compute GPA/CGPA                  | System        | ⬜     | No grading engine           |
| Decide progression/standing       | Exam board    | ⬜     | No progression rules        |
| Record competency evidence (TVET) | Assessor      | ⬜     | No competency model         |
| Handle a result appeal            | Registrar     | ⬜     | No appeal workflow          |

## 8. Finance — billing, payments, ledger and payroll

| Action                            | Persona          | Status | Notes                   |
| --------------------------------- | ---------------- | ------ | ----------------------- |
| Configure a fee schedule          | Finance admin    | ⬜     | No billing API          |
| Add fee items and instalments     | Finance admin    | ⬜     | No billing API          |
| Assign fees to a learner/cohort   | Finance admin    | ⬜     | No billing API          |
| Configure discounts/scholarships  | Finance admin    | ⬜     | No billing API          |
| Issue an invoice                  | Billing officer  | ⬜     | No billing API          |
| View/print an invoice             | Guardian/learner | ⬜     | No portal/API           |
| Issue a credit note               | Finance manager  | ⬜     | No billing API          |
| Send a statement/dunning reminder | Finance          | ⬜     | No billing/notification |
| Pay by card                       | Guardian         | ⬜     | No PSP integration      |
| Pay by bank transfer              | Guardian         | ⬜     | No reconciliation       |
| Pay by mobile money               | Guardian         | ⬜     | No PSP integration      |
| Record a cash/cheque receipt      | Cashier          | ⬜     | No payments API         |
| Receive and verify a PSP webhook  | System           | ⬜     | No payments service     |
| Allocate a payment to an invoice  | System/finance   | ⬜     | No payments API         |
| Handle an unmatched payment       | Finance          | ⬜     | No reconciliation queue |
| Refund a payment                  | Finance manager  | ⬜     | No refund workflow      |
| Reconcile daily settlement        | Finance          | ⬜     | No reconciliation       |
| Configure chart of accounts       | Accountant       | ⬜     | No ledger               |
| Post a journal                    | Accountant       | ⬜     | No ledger               |
| View trial balance/statements     | Finance manager  | ⬜     | No ledger reporting     |
| Configure and track budgets       | Finance manager  | ⬜     | No budget module        |
| Raise a purchase order            | Procurement      | ⬜     | No procurement          |
| Receive goods and match invoice   | Procurement      | ⬜     | No procurement          |
| Run payroll                       | Payroll officer  | ⬜     | No payroll              |
| Approve/lock payroll              | Payroll manager  | ⬜     | No payroll              |
| Generate payslips                 | Payroll          | ⬜     | No payroll              |
| Generate statutory/bank files     | Payroll          | ⬜     | No payroll              |

## 9. HR

| Action                                 | Persona       | Status | Notes            |
| -------------------------------------- | ------------- | ------ | ---------------- |
| Create a staff record                  | HR officer    | ⬜     | No HR API        |
| Manage contracts and effective dates   | HR officer    | ⬜     | No HR API        |
| Record qualifications/certifications   | HR officer    | ⬜     | No HR API        |
| Request/approve leave                  | Staff/manager | ⬜     | No HR API        |
| Track leave balances                   | HR            | ⬜     | No HR API        |
| Manage recruitment pipeline            | HR            | ⬜     | No recruitment   |
| Record appraisals                      | Manager       | ⬜     | No appraisal     |
| Staff self-service (payslips, profile) | Staff         | ⬜     | No portal        |
| Alert on expiring certifications       | HR            | ⬜     | No notifications |

## 10. Operations

| Action                             | Persona           | Status | Notes                     |
| ---------------------------------- | ----------------- | ------ | ------------------------- |
| Catalogue a library title/copy     | Librarian         | ⬜     | No library API            |
| Issue/return a book                | Librarian         | ⬜     | No library API            |
| Reserve a title                    | Learner           | ⬜     | No library API            |
| Charge/waive a library fine        | Librarian         | ⬜     | No library/billing link   |
| Create a transport route/stop      | Transport manager | ⬜     | No transport API          |
| Assign a learner to a route        | Transport manager | ⬜     | No transport API          |
| Start/end a trip                   | Driver            | ⬜     | No transport API          |
| View live trip status              | Guardian          | ⬜     | No realtime/transport API |
| Record a transport incident        | Transport manager | ⬜     | No transport API          |
| Allocate a hostel bed              | Warden            | ⬜     | No hostel API             |
| Take hostel roll-call              | Warden            | ⬜     | No hostel API             |
| Approve an exeat                   | Warden/guardian   | ⬜     | No hostel API             |
| Log a visitor                      | Warden            | ⬜     | No visitor log            |
| Record stock receipt/issue         | Storekeeper       | ⬜     | No inventory API          |
| Track an asset/custodian           | Operations        | ⬜     | No inventory API          |
| Schedule maintenance               | Operations        | ⬜     | No inventory API          |
| Record a clinic visit              | Nurse             | ⬜     | No health API             |
| Administer medication              | Nurse             | ⬜     | No health API             |
| Record immunisation                | Nurse             | ⬜     | No health API             |
| Flag an allergy                    | Nurse             | ⬜     | No health API             |
| Configure meal plans/allergy flags | Cafeteria         | ⬜     | Post-GA                   |
| Book a facility                    | Operations        | ⬜     | Post-GA                   |

## 11. Learning, communication and engagement

| Action                            | Persona          | Status | Notes                |
| --------------------------------- | ---------------- | ------ | -------------------- |
| Publish course resources          | Teacher          | ⬜     | No LMS API           |
| Create an assignment              | Teacher          | ⬜     | No LMS API           |
| Submit an assignment              | Learner          | ⬜     | No LMS API           |
| Grade with a rubric               | Teacher          | ⬜     | No LMS API           |
| Take a quiz                       | Learner          | ⬜     | No LMS API           |
| Post in a moderated discussion    | Learner/teacher  | ⬜     | No LMS API           |
| Send an announcement              | Admin/teacher    | ⬜     | No communication API |
| Message a teacher/guardian        | Guardian/teacher | ⬜     | No messaging         |
| Set notification preferences      | All              | ⬜     | No notification API  |
| Send an emergency broadcast       | Authorised staff | ⬜     | No notification API  |
| Record a behaviour/merit incident | Teacher          | ⬜     | No engagement API    |
| Apply a sanction/reward           | Pastoral lead    | ⬜     | No engagement API    |
| Manage a club/activity            | Activities lead  | ⬜     | No engagement API    |
| Manage alumni directory           | Alumni office    | ⬜     | Post-GA              |
| Run a fundraising campaign        | Advancement      | ⬜     | Post-GA              |
| Manage research/grants            | Research office  | ⬜     | Post-GA              |
| Manage accreditation evidence     | Quality lead     | ⬜     | Post-GA              |

## 12. Reporting, API and integrations

| Action                               | Persona          | Status | Notes                                 |
| ------------------------------------ | ---------------- | ------ | ------------------------------------- |
| View role-scoped dashboards          | Admin/leadership | ⬜     | No reporting service                  |
| Run an ad-hoc report                 | Admin            | ⬜     | No reporting service                  |
| Export CSV/XLSX/PDF                  | Admin            | ⬜     | No export pipeline                    |
| Schedule a report                    | Admin            | ⬜     | No scheduler                          |
| View cross-institution analytics     | Group admin      | ⬜     | No reporting service                  |
| Use the public REST API              | Integrator       | 🟡     | Gateway skeleton; no domain endpoints |
| Subscribe to webhooks                | Integrator       | ⬜     | No integration service                |
| Import/export CSV                    | Admin            | ⬜     | No import tooling                     |
| OneRoster/Ed-Fi import               | Integrator       | ⬜     | No adapter                            |
| Google Workspace / Microsoft 365 SSO | IT admin         | ⬜     | No integration                        |
| Moodle/LTI integration               | Teacher          | ⬜     | No integration                        |
| Accounting export                    | Finance          | ⬜     | No integration                        |
| Government EMIS export               | Admin            | ⬜     | No integration                        |
| Biometric/turnstile device feed      | Operations       | ⬜     | No device integration                 |
| Email/SMS delivery                   | System           | 🟡     | Email only, synchronous; tenant SMTP  |
| AI assistant/copilot                 | Staff            | ⬜     | Post-GA                               |

## 13. Security, privacy and compliance

| Action                             | Persona    | Status | Notes                                       |
| ---------------------------------- | ---------- | ------ | ------------------------------------------- |
| Enforce MFA for privileged roles   | Security   | ⬜     | Auth exists; MFA not implemented            |
| Enforce tenant isolation in depth  | Security   | 🟡     | RLS on identity/notification tables; doctor + CI check; dev DB bypasses (owner role) |
| Pass cross-tenant test suite       | Security   | 🟡     | CI RLS smoke test only; no two-tenant suite |
| Encrypt restricted fields          | Security   | ⬜     | No field encryption                         |
| Rotate secrets/keys                | Security   | 🟡     | Mail key versions supported; internal token rotation tooling missing |
| Record tamper-evident audit events | Security   | ⬜     | No audit service                            |
| Export audit evidence              | Auditor    | ⬜     | No audit API                                |
| Handle a data-subject request      | DPO        | ⬜     | No DSAR workflow                            |
| Manage consent/withdrawal          | Guardian   | ⬜     | No consent API                              |
| Enforce retention/legal hold       | Compliance | ⬜     | No retention jobs                           |
| Run a DPIA                         | Compliance | 🟡     | Process defined; no completed DPIA          |
| Pass a penetration test            | Security   | ⬜     | Not scheduled                               |
| Run vulnerability management       | Security   | 🟡     | CI scans planned; not wired                 |
| Handle a security incident         | Security   | 🟡     | Runbooks planned; no drills                 |
| Restore from backup                | SRE        | ⬜     | Runbook includes session/token invalidation; not automated or drilled |

## 14. Engineering, delivery and operations

| Action                                   | Persona    | Status | Notes                        |
| ---------------------------------------- | ---------- | ------ | ---------------------------- |
| Run the monorepo locally                 | Engineer   | ✅     | `pnpm install`, `pnpm dev`   |
| Typecheck all projects                   | Engineer   | ✅     | `pnpm typecheck` (CI)        |
| Run unit tests                           | Engineer   | ✅     | `pnpm test` (CI)             |
| Run integration tests (Postgres/Workers) | Engineer   | 🟡     | CI Postgres 18 job: migrate, seed, doctor, RLS smoke |
| Run contract tests                       | Engineer   | ⬜     | No contract tests            |
| Run E2E tests                            | QA         | ⬜     | No Playwright suite          |
| Run accessibility tests                  | QA         | ⬜     | No axe suite                 |
| Run load/performance tests               | SRE        | ⬜     | No k6 suite                  |
| Run security scans (SAST/DAST/SCA)       | Security   | 🟡     | CI scaffold; scans not wired |
| Build Cloudflare Workers                 | Engineer   | ✅     | All services + portal (CI)   |
| Validate Worker bundles                  | Engineer   | ✅     | Dry-run: gateway, identity, tenant, notification, translation, portal |
| Deploy to preview per PR                 | Engineer   | ⬜     | No preview pipeline          |
| Manage infrastructure with Terraform     | Platform   | ⬜     | No Terraform yet             |
| Serve generated OpenAPI + Swagger UI     | Developer  | ✅     | Dev only; 404 in production  |
| Emit traces/metrics/logs                 | SRE        | ⬜     | No observability             |
| Define SLOs/alerts                       | SRE        | ⬜     | No dashboards                |
| Test DR/failover                         | SRE        | ⬜     | No DR drill                  |
| Migrate legacy data                      | Delivery   | ⬜     | No migration tooling         |
| Train users                              | CS         | ⬜     | No training materials        |
| Run UAT                                  | QA/CS      | ⬜     | No UAT scripts               |
| Run a pilot                              | CS         | ⬜     | No pilot cohort              |
| Launch GA                                | Leadership | ⬜     | Not ready                    |

## 15. Cross-level coverage

| Level                | Distinct actions                                                          | Status |
| -------------------- | ------------------------------------------------------------------------- | ------ |
| Early years / creche | Daily diary, naps/meals, ratios, observations, pickup authorisation       | ⬜     |
| Primary              | Class teacher, continuous assessment, guardian communication              | ⬜     |
| Secondary            | Subject teachers, options/streams, terminal exams, transcripts, boarding  | ⬜     |
| TVET                 | Competency-based assessment, workshop hours, trade certification          | ⬜     |
| College / university | Programme registration, credits, GPA/CGPA, academic standing, transcripts | ⬜     |
| Training provider    | Rolling intakes, cohorts, corporate billing, certificates                 | ⬜     |
| Multi-academy group  | Cross-institution reporting, shared services, delegated admin             | ⬜     |

## 16. Definition of done for ticking an action

An action may be marked ✅ only when all of the following exist:

- [ ] API/route implemented with Zod validation.
- [ ] Authorization + tenant isolation tests.
- [ ] Database migration (if stateful) and rollback path.
- [ ] Unit + integration tests.
- [ ] OpenAPI metadata and Swagger UI entry.
- [ ] Audit event for sensitive actions.
- [ ] Failure behaviour (timeout/retry/DLQ) documented.
- [ ] UI flow (if user-facing) with accessibility checks.
- [ ] Docs and runbook updated.
- [ ] Verified in a preview/staging environment.

## 17. Next items to tick

1. Apply the RLS migration to dev; Hyperdrive (caching disabled) + `athena_app` role in every
   environment.
2. Tenant provisioning slice: create tenant → institution → admin invite.
3. Identity hardening: MFA for staff, Turnstile, lockout/backoff, auth audit events, self-signup
   role decision.
4. Authorization PDP: permission catalog + Cedar/ReBAC decision endpoint.
5. Audit outbox → Queue → tamper-evident sink.
6. Internal auth: dual-token rotation, then per-caller signed tokens (ADR-0013).

Blocked by the launch-region decision and the self-signup role decision.
