# Master Action Checklist

> **Status:** Living · **Owner:** Product & Engineering · **Updated:** 2026-12-29
>
> Every action the platform must support, grouped by module. **Status is implementation status**, not
> whether the action is specified — every action below has a written requirement or design in
> [`docs/`](../../README.md). Update this file in the same PR that changes an action's status.

## Status legend

| Symbol | Meaning                                                                              |
| ------ | ------------------------------------------------------------------------------------ |
| ✅     | **Done** — implemented and verified by code, test, build or runtime check            |
| 🔵     | **Built** — usable from start to finish, but not everything in section 17 is proven yet |
| 🟡     | **Partial** — some of it works; the note says what is missing |
| ⬜     | **Not started** — no implementation yet                                              |
| 🔒     | **Blocked** — needs a decision, credential or external dependency                    |

## Current position

| Phase            | Status | Evidence / gap                                                                                                              |
| ---------------- | ------ | --------------------------------------------------------------------------------------------------------------------------- |
| 0 — Discovery    | ✅     | Vision, personas, requirements, risks, cost, capability map                                                                 |
| 1 — Architecture | ✅     | System architecture, service catalog, data model, security, ADRs                                                            |
| 2 — Foundation   | 🟡     | Everything a school needs to sign in and be set up is built, with an owner console, an audit log and a live staging site. Missing: production, monitoring, automated browser tests |
| 3 — Core MVP     | 🟡     | Setup, learners, admissions, schedule, attendance, assessment, fees and family access are built. Missing: online payments (on hold), documents, transcripts |
| 4 — Expansion    | 🟡     | Timetables by hand, announcements and absence requests are built. The rest is planned in stages in the [feature roadmap](../roadmap/feature-roadmap.md) |
| 5 — Hardening    | ⬜     | Pen test, load, DR, accessibility audit, SOC 2 readiness                                                                    |
| 6 — Pilot & UAT  | ⬜     | Pilot institutions, migration, UAT, hypercare                                                                               |
| 7 — GA & operate | ⬜     | Wave rollout, SLOs, support scale, cost optimisation                                                                        |

### What is actually running today

| Capability                      | Status | Evidence                                                                 |
| ------------------------------- | ------ | ------------------------------------------------------------------------ |
| Monorepo + Turborepo            | ✅     | `apps/*`, `services/*`, `packages/*`; `pnpm typecheck/test/build` in CI                        |
| Nuxt portal                     | 🔵     | Every page of the modules in sections 1–9, phone layout, en/fr/es, security headers, localised errors |
| Eight service Workers + portal  | 🟡     | tenant, identity, academic, notification and translation do the work; gateway, authorization and audit only answer health checks |
| Shared packages                 | ✅     | `contracts`, `platform`, `domain-kit`, `database`; tests under `test/`                         |
| Generated OpenAPI + Swagger UI  | ✅     | `nitro dev` only; never served in production (`openAPI.production: false`)                     |
| Drizzle v1 RC + migration + MCP | ✅     | Schema by entity, migrations, `db:doctor`, `withTenant`, guarded seed                          |
| Self-hosted auth flows          | 🔵     | Signup/verify/resend/login/logout/forgot/reset/change, two-step sign-in, audited; sign-in pauses after 5 wrong passwords (1 to 60 minutes) |
| Tenant resolution by host       | 🔵     | Verified domains of open schools; 60 s cache; Hyperdrive on staging |
| Domain-scoped sessions          | 🔵     | Host-only cookie, 8 h, re-validated every request (30 s cache), live role                      |
| Internal service auth           | 🟡     | Phase 1 shared token + binding-only reachability; phase 2 signed tokens pending (ADR-0013)    |
| Auth rate limiting              | 🟡     | `AUTH_RATE_LIMITER` per IP + subject; optional Turnstile on sign-up, forgot password and applications (needs the two keys) |
| UUIDv7                          | ✅     | DB default `uuidv7()`; Zod `uuidV7Schema`                                                       |
| Nuxt auto-imports               | ✅     | `imports.autoImport = true`                                                                     |
| CI                              | ✅     | i18n check, lint, typecheck, test, build, Wrangler dry-run, Postgres 18 RLS job                |
| PostgreSQL / Hyperdrive / RLS   | 🟡     | RLS with doctor and CI check; Hyperdrive on staging; production database not created |
| Authorization PDP / Cedar       | ⬜     | Roles and permissions are tenant data; no policy engine                                                    |
| Tenant provisioning             | 🟡     | Separate owner console; schools ask and an owner approves; create, suspend and reopen; no removal yet |
| Audit outbox / Queue            | 🟡     | Append-only `audit.events`, written after each change (best effort); no outbox, queue or hash chain |
| Terraform / preview envs        | ⬜     | Not created                                                                                     |
| Observability / SLOs / DR       | ⬜     | Not created                                                                                     |
| E2E / load / security tests     | ⬜     | Not created                                                                                     |

**Not yet implemented (security-relevant):** SPF/DKIM checks for tenant From domains, full-strength
password hashing (needs the paid plan), production’s own Turnstile widget, internal token rotation tooling, automated session/token invalidation after a PITR restore.

**Databases:** each one needs `pnpm db:migrate` before it runs this code; the newest migration is
`teachers`. Until then classes, levels, teachers and changes sent from a device cannot be loaded or saved.

**Current phase:** Phase 4 — Expansion, starting with stage 1 of the
[feature roadmap](../roadmap/feature-roadmap.md). Online payments (phase 3) are on hold; they will use Paystack’s
test mode on local and staging. Open foundation items are in [Phase 2 status](phase-2-status.md).

---

## 1. Public site, access and identity

| Action                                    | Persona            | Status | Notes                                                                         |
| ----------------------------------------- | ------------------ | ------ | ----------------------------------------------------------------------------- |
| View public institution/programme pages   | Visitor            | 🟡     | Static Nuxt prototype; no tenant-aware content                                |
| Start an application from the public site | Prospective family | 🟡     | `/admissions/apply`; no documents or application fee |
| Sign up / accept an invitation            | New user           | 🟡     | Self-signup with uniform response + verification; invitation acceptance built; role self-selection pending decision |
| Log in with email/password                | All                | 🔵     | Verified email, open school, active membership, rate limits, pause after wrong passwords, audited; optional or compulsory second step |
| Log out                                   | All                | 🔵     | Clears `nuxt-auth-utils` cookie and revokes the session row                   |
| Resolve tenant from the request host      | Platform           | 🔵     | Verified domains of open schools; 60 s cache; Hyperdrive on staging |
| Log in with school SSO (SAML/OIDC)        | Staff/learner      | ⬜     | Optional enterprise federation; self-hosted login is primary                  |
| Enrol MFA (passkey/TOTP)                  | All                | 🟡     | Authenticator app and recovery codes; no passkeys                             |
| Reset password / recover account          | All                | 🔵     | Forgot/reset/change implemented; revokes sessions in all tenants; audited     |
| Switch tenant/institution                 | Multi-tenant user  | 🟡     | Switching between schools of one tenant is built; each tenant has its own address and sign-in |
| Update own profile                        | All                | 🟡     | Settings › Profile: name |
| Invite user / resend invite / revoke      | Admin              | 🔵     | One or many in one request; edit sends a new link and revokes the old one |
| Assign/remove roles and scopes            | Admin              | 🟡     | Default roles can be changed, own roles created, several per person; a role for chosen schools only: stage 1 |
| Delegate administration to a head teacher | Tenant admin       | 🟡     | Own role with chosen permissions; applies to every school of the tenant |
| Provision/deprovision users via SCIM      | IT admin           | ⬜     | Optional enterprise SCIM; not implemented                                     |
| Create/rotate/revoke API keys             | Integrator         | ⬜     | No API keys                                                                   |
| Use Drizzle v1 RC + MCP                   | Engineer           | ✅     | `@athena/database`, generated migration, `opencode.json` MCP                  |
| Apply migration + seed local Postgres     | Engineer           | 🔵     | Works; CI runs every migration on PostgreSQL 18 |
| Break-glass support access                | Platform operator  | ⬜     | No flow                                                                       |
| Revoke sessions/devices                   | Admin/user         | 🔵     | Settings › Security lists devices and signs them out; password change and reset sign out everywhere |
| View/export audit trail                   | Auditor/admin      | 🔵     | Audit log page: filters and CSV export                                        |
| Health check                              | Platform           | ✅     | `/health` on all services; gateway `/api/v1/health`                           |
| View generated API docs                   | Developer          | ✅     | `/openapi.json` and `/docs` under `nitro dev` only                            |

## 2. Tenant and institution setup

| Action                                           | Persona           | Status | Notes                        |
| ------------------------------------------------ | ----------------- | ------ | ---------------------------- |
| Create a tenant (provision)                      | Platform operator | 🔵     | School, address and administrator invitation in one step, from the console or an approved request |
| Find a school from the main address | Visitor | 🔵 | `/find-school`: by name, address or school ID |
| Ask for a school | Visitor | 🔵 | `/request-school` with a confirmed email; an owner approves or declines in the console |
| Configure plan, entitlements and region          | Platform operator | 🟡     | The owner console allows modules per customer; no plans or regions |
| Switch modules on and off per school | Admin | 🔵 | Settings › Modules; the server closes what is off |
| See birthdays of learners and staff | Staff | 🔵 | Dashboard, and a whole month at a time |
| Create an institution (school/college/campus)    | Tenant admin      | 🔵     | Built (setup foundation) |
| Create a campus and address                      | Tenant admin      | 🔵     | Built (setup foundation) |
| Configure timezone, currency, locale             | Tenant admin      | 🔵     | Per school |
| Brand the portal (logo/colours/domain)           | Tenant admin      | 🟡     | School colours, and a logo in private R2 storage |
| Map a custom domain + TLS                        | Tenant admin      | ⬜     | Schools use a system address; own domains need Cloudflare for SaaS |
| Configure institution type (creche → university) | Tenant admin      | 🔵     | Type drives calendar, levels and wording |
| Configure academic year and terms                | Registrar         | 🔵     | Terms/semesters/trimesters/quarters/blocks/intakes/year-round |
| Configure levels/age bands                       | Registrar         | 🔵     | Templates per school type |
| Create programmes                                | Registrar         | 🔵     | Built (setup foundation) |
| Create courses/subjects with credits             | Registrar         | 🔵     | Built (setup foundation) |
| Version a curriculum/framework                   | Academic lead     | ⬜     | Not built |
| Create sections/classes with capacity            | Registrar         | 🔵     | Built (setup foundation) |
| Assign teachers to sections                      | Registrar         | 🔵     | Academics › Teachers: who teaches, what they can teach and take this year; per level a class teacher or subject teachers |
| Create rooms and resources                       | Operations        | 🟡     | Room names are typed on classes and lessons, with clash checks; no room records, sizes or equipment |
| Configure grading schemes                        | Academic lead     | 🔵     | Settings › Assessment |
| Set the formats of numbers | Admin | 🔵 | Settings › Numbering: admission, application, staff, invoice and receipt numbers; the staff format is not used yet |
| Maintain the organogram | Admin | 🔵 | Organisation: positions, who holds them, directory and tree view |
| Configure calendar/holidays                      | Registrar         | 🔵     | Schedule: known public holidays (Ghana) are added by themselves; registers close on holidays and between terms |
| Bulk import institution setup                    | Tenant admin      | 🔵     | Set up from Excel (`/setup`) |
| Roll over to a new academic year                 | Registrar         | 🔵     | Learners › Next year: promote, repeat or graduate, and copy classes |

## 3. Admissions

| Action                                     | Persona            | Status | Notes                   |
| ------------------------------------------ | ------------------ | ------ | ----------------------- |
| Open/close an intake                       | Admissions officer | 🔵     | Dates, levels and places per intake |
| Publish an application form                | Admissions officer | ⬜     | No form builder         |
| Save an application draft                  | Applicant          | ⬜     | The public form does not keep a draft |
| Upload application documents               | Applicant          | ⬜     | Feature roadmap, stage 8 |
| Pay an application fee                     | Applicant          | ⬜     | Needs online payments, which are on hold |
| Submit an application                      | Applicant          | 🔵     | Public form, or added by staff; duplicate child refused per intake |
| Track application status                   | Applicant          | 🔵     | Private link by email |
| Review/score an application                | Admissions officer | 🟡     | Review status, internal notes, history; no scoring |
| Detect duplicate applicants                | Admissions officer | 🔵     | Same name and birth date in an intake; existing guardians found by phone |
| Waitlist an applicant                      | Admissions officer | 🟡     | Status only; no automatic promotion |
| Issue an offer                             | Admissions officer | 🔵     | Answer-by date, message, places checked |
| Accept an offer / pay deposit              | Applicant          | 🟡     | Accept online; no deposit |
| Decline or let an offer expire             | Applicant/system   | 🔵     | Declined online; an expired offer cannot be accepted |
| Convert an accepted applicant to a learner | Registrar          | 🔵     | Learner, guardian and class in one transaction |
| Bulk import/export applications            | Admissions officer | ⬜     | No import tooling       |

## 4. Student records, guardians and enrolment

| Action                                 | Persona            | Status | Notes                   |
| -------------------------------------- | ------------------ | ------ | ----------------------- |
| Create a learner record                | Registrar          | 🔵     | Learners page + `POST student/learners` (guardians and first class in one transaction) |
| Edit learner profile                   | Registrar          | 🔵     | Profile page with Overview / Guardians / Enrolment history; health notes only for `learners.manage`; details also without internet |
| Generate/assign a student number       | Registrar          | 🔵     | In the school’s own format from Settings › Numbering, or typed by the school |
| Link a guardian to a learner           | Registrar          | 🔵     | New or existing guardian (found by phone, shared by siblings); relationship, primary, emergency, fee payer, pick-up, lives with |
| Verify guardian relationship           | Registrar          | ⬜     | No verification flow    |
| Invite guardian to the portal          | Registrar          | 🔵     | From the learner profile, or many at once by class, level or school; learners can have accounts too |
| Manage authorised pick-up persons      | Guardian/registrar | 🟡     | A guardian can be marked as allowed to pick up; no other people, photos or log |
| Record consent (medical, media, trips) | Guardian           | ⬜     | Stage 1: one consent record per purpose |
| Create/manage a support plan/IEP       | SEN lead           | ⬜     | Stage 10 |
| Record a safeguarding concern | Safeguarding lead | ⬜ | Stage 10; named people only, with a log of who opened it |
| Change learner status                  | Registrar          | 🔵     | Active, suspended, graduated, transferred, withdrawn, deceased; leaving closes the active enrolment |
| Enrol a learner in a section/term      | Registrar          | 🔵     | Class per academic year; one active enrolment per learner per year; closed years refused |
| Bulk enrol a cohort                    | Registrar          | 🔵     | Class roster › Enrol learners; learner import places people in classes; Learners › Next year moves whole classes |
| Enforce section capacity               | Registrar          | 🔵     | Class row locked (`FOR UPDATE`) during enrolment; `CLASS_FULL` unless overridden |
| Transfer a learner between sections    | Registrar          | 🔵     | Move class within a year keeps history (`moved` + new row) |
| Withdraw a learner                     | Registrar          | 🔵     | Status change or end enrolment (completed, promoted, repeated, transferred, withdrawn) |
| Move a learner to alumni               | Registrar          | 🟡     | `graduated` status closes the enrolment as completed; no alumni portal |
| Search learner records                 | Staff              | 🔵     | Name/admission-number search with level, class, status and house filters (Postgres ILIKE; no search service) |
| Make learner ID cards | Registrar | 🔵 | Learners › ID cards: one or many, with a QR code, as PDF |
| Export learner records                 | Admin              | 🔵     | Learners › Export (Excel, filtered, in the audit log, without health notes) |

## 5. Scheduling and timetabling

| Action                               | Persona          | Status | Notes                   |
| ------------------------------------ | ---------------- | ------ | ----------------------- |
| Define periods/day structure         | Registrar        | 🔵     | Schedule › School day |
| Generate a timetable                 | Scheduler        | ⬜     | Feature roadmap, stage 6 |
| Manually edit and validate timetable | Scheduler        | 🔵     | Schedule › Timetables; drag and drop, or Shift and the arrow keys |
| Detect teacher/room/learner clashes  | Scheduler        | 🔵     | Teacher and room, across schools; one lesson per class and period |
| Publish a timetable                  | Scheduler        | 🔵     | Per term, for the whole school; hidden until published |
| View timetable by learner            | Learner/guardian | 🔵     | Family › Schedule |
| View timetable by teacher            | Teacher          | 🔵     | Schedule › Week |
| View timetable by room               | Operations       | 🔵     | Schedule › Week |
| Record a substitution                | Scheduler        | ⬜     | Feature roadmap, stage 6 |
| Schedule exams and rooms             | Exams officer    | ⬜     | Feature roadmap, stage 6; exam days can be put in the calendar |
| Assign invigilators                  | Exams officer    | ⬜     | Feature roadmap, stage 6 |

## 6. Attendance

| Action                            | Persona           | Status | Notes                    |
| --------------------------------- | ----------------- | ------ | ------------------------ |
| Open a register (daily/period)    | Teacher           | 🟡     | Daily, or morning and afternoon; class teachers only; no register per lesson |
| Mark attendance online            | Teacher           | 🔵     | Present/late/absent/excused/sick/suspended/remote/not expected, reasons, minutes late; drafts, submit, version check |
| Mark attendance offline           | Teacher           | 🔵     | Own classes, last and next 7 days; needs a PIN to open the app again without internet |
| Sync offline records exactly once | Teacher           | 🔵     | `academic.applied_changes`; a repeated change is answered, not saved again |
| Correct an attendance record      | Teacher/registrar | 🔵     | Teachers within the edit window, managers any day; reason required; additive `attendance.corrections` |
| Submit an absence request         | Guardian          | 🔵     | Family page › Attendance › Report an absence |
| Approve/reject an absence         | Registrar         | 🔵     | Attendance › Absence requests; approved days are filled in on the register |
| Configure absence thresholds      | Admin             | 🟡     | Settings › Attendance: registers per day, edit window, weekends, low-attendance %; no escalation yet |
| Send absence alerts to guardians  | System            | 🟡     | Email to the main contact when today's register is submitted; off by default; no SMS |
| Record staff clock-in/out         | Staff             | ⬜     | Feature roadmap, stage 2 |
| View attendance summaries         | Staff/guardian    | 🔵     | Staff reports and the family page |
| Export attendance reports         | Admin             | 🟡     | Class report CSV (client-side); export not audited yet |

## 7. Assessment, report cards and transcripts

| Action                            | Persona       | Status | Notes                       |
| --------------------------------- | ------------- | ------ | --------------------------- |
| Configure a grading scheme        | Academic lead | 🔵     | Presets (WASSCE, BECE, standards-based, letters, GPA) or own bands; versioned |
| Configure GPA/competency rules    | Academic lead | 🟡     | GPA preset with grade points; no competency model |
| Create an assessment              | Teacher       | 🔵     | Per class, subject and term; class teachers, subject teachers and managers; teachers also without internet |
| Enter marks individually          | Teacher       | 🔵     | Mark sheet with flags, drafts, version check, reasoned corrections; also without internet |
| Bulk import marks                 | Teacher       | 🔵     | Mark sheet › Import marks: Excel, CSV or pasted cells |
| Score with a rubric               | Teacher       | ⬜     | No rubric support           |
| Submit marks for moderation       | Teacher       | ⬜     | Stage 9 |
| Moderate marks                    | Moderator     | ⬜     | Stage 9 |
| Approve results at exam board     | Exams officer | ⬜     | Stage 9 |
| Publish results                   | Exams officer | 🔵     | Per class and term, by managers; frozen and marks locked until reopened |
| Generate report cards             | Registrar     | 🔵     | Per learner, or a whole class on one sheet each, downloaded as PDF or printed; no server-made PDF |
| Issue transcripts                 | Registrar     | ⬜     | Stage 9 |
| Verify a transcript               | Third party   | ⬜     | Stage 9 |
| Reissue/amend a transcript        | Registrar     | ⬜     | Stage 9 |
| Compute GPA/CGPA                  | System        | ⬜     | Grade points exist per subject; no term or cumulative average |
| Decide progression/standing       | Exam board    | 🟡     | Staff promote, repeat or graduate by hand; no rules |
| Record competency evidence (TVET) | Assessor      | ⬜     | No competency model         |
| Handle a result appeal            | Registrar     | ⬜     | Stage 9 |
| Issue a letter or certificate from a template | Registrar | ⬜ | Templates in stage 1, letters and certificates in stage 9 |

## 8. Finance — billing, payments, ledger and payroll

| Action                            | Persona          | Status | Notes                   |
| --------------------------------- | ---------------- | ------ | ----------------------- |
| Configure a fee schedule          | Finance admin    | 🔵     | Per term or year, by level |
| Add fee items and instalments     | Finance admin    | 🟡     | Fee lines for everyone, day learners or boarders; instalments: stage 3 |
| Assign fees to a learner/cohort   | Finance admin    | 🔵     | To the school, levels, classes or chosen learners, with a preview; from a fee structure or as a one-off charge |
| Configure discounts/scholarships  | Finance admin    | 🟡     | Discount on one or many invoices with a reason; schemes with rules: stage 3 |
| Issue an invoice                  | Billing officer  | 🔵     | Numbered in the school's own format; never issued twice for the same fees |
| Email an invoice                  | Finance          | 🔵     | One, several or all that match a filter, to the guardians who pay, with the invoice attached as a PDF |
| Email a receipt | Finance | 🔵 | One, several or all that match a filter, to the guardians who pay, as a PDF in the school's receipt design; reversed payments are left out |
| View/print an invoice             | Guardian/learner | 🔵     | Exports in the school's own design, for staff and families; downloads as PDF |
| Design the invoice | Finance admin | 🔵 | Fees › Invoice design: layout, paper, amount colours, payment instructions, live preview |
| See fee charts and what is behind them | Finance | 🔵 | Fees overview: click a part of a chart to list it |
| Issue a credit note               | Finance manager  | ⬜     | Stage 3 |
| Send a statement/dunning reminder | Finance          | 🟡     | Fees › Invoices: email reminders for chosen invoices; statements and automatic reminders: stage 3 |
| Pay by card                       | Guardian         | ⬜     | No PSP integration      |
| Pay by bank transfer              | Guardian         | ⬜     | No reconciliation       |
| Pay by mobile money               | Guardian         | ⬜     | No PSP integration      |
| Record a cash/cheque receipt      | Cashier          | 🔵     | Cash, mobile money, bank, card, cheque; the amount owed is filled in; A5 receipt in the school’s invoice design |
| Receive and verify a PSP webhook  | System           | ⬜     | No payments service     |
| Allocate a payment to an invoice  | System/finance   | 🔵     | Oldest first, credit kept |
| Handle an unmatched payment       | Finance          | ⬜     | No reconciliation queue |
| Refund a payment                  | Finance manager  | ⬜     | Stage 3 |
| Carry balances over to the next term and year | Finance | ⬜ | Stage 3 |
| Close the cash desk for the day | Cashier | ⬜ | Stage 3 |
| Run a petty cash float | Cashier | ⬜ | Stage 5 |
| Claim an expense | Staff | ⬜ | Stage 5 |
| Give and repay a staff loan or salary advance | Payroll officer | ⬜ | Stage 4 |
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
| Create a staff record                  | HR officer    | 🟡     | Accounts, roles and organogram positions only; no staff file. Feature roadmap, stage 2 |
| Give a staff ID in the school’s format | HR officer | ⬜ | Stage 2; the format can already be set |
| Manage contracts and effective dates   | HR officer    | ⬜     | No HR API        |
| Record qualifications/certifications   | HR officer    | ⬜     | No HR API        |
| Request/approve leave                  | Staff/manager | ⬜     | No HR API        |
| Track leave balances                   | HR            | ⬜     | No HR API        |
| Manage recruitment pipeline            | HR            | ⬜     | No recruitment   |
| Record appraisals                      | Manager       | ⬜     | No appraisal     |
| Staff self-service (payslips, profile) | Staff         | ⬜     | Stage 2: own details with approval, leave, requests; payslips in stage 4 |
| Alert on expiring certifications       | HR            | ⬜     | No notifications |
| Clear a leaver (assets, books, money owed) | HR officer | ⬜ | Stage 2, completed by stage 5 |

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
| Log a visitor                      | Front desk/warden | ⬜     | Stage 10 |
| Record stock receipt/issue         | Storekeeper       | ⬜     | No inventory API          |
| Assign property to a staff member, learner or room | Storekeeper | ⬜     | Stage 5 |
| Acknowledge, return or report lost property | Staff/learner | ⬜ | Stage 5 |
| Count assets by scanning their labels | Storekeeper | ⬜ | Stage 5 |
| Schedule maintenance               | Operations        | ⬜     | No inventory API          |
| Record a clinic visit              | Nurse             | ⬜     | No health API             |
| Administer medication              | Nurse             | ⬜     | No health API             |
| Record immunisation                | Nurse             | ⬜     | No health API             |
| Flag an allergy                    | Nurse             | ⬜     | No health API             |
| Configure meal plans/allergy flags | Cafeteria         | ⬜     | Stage 10 |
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
| Send an announcement              | Admin/teacher    | 🔵     | Announcements: school, level or class; in the app and by email |
| Message a teacher/guardian        | Guardian/teacher | ⬜     | Stage 7 |
| Send SMS and WhatsApp messages | Admin | ⬜ | Stage 7 |
| See a list of notifications in the app | All | ⬜ | Stage 1 |
| Set notification preferences      | All              | ⬜     | Feature roadmap, stage 7 |
| Send an emergency broadcast       | Authorised staff | ⬜     | Feature roadmap, stage 7 |
| Record a behaviour/merit incident | Teacher          | ⬜     | No engagement API    |
| Apply a sanction/reward           | Pastoral lead    | ⬜     | No engagement API    |
| Manage a club/activity            | Activities lead  | ⬜     | Club events can be put in the calendar; no members |
| Manage alumni directory           | Alumni office    | ⬜     | Stage 10 |
| Keep a daily diary for young children | Class teacher | ⬜ | Stage 10 |
| Run a fundraising campaign        | Advancement      | ⬜     | Stage 10: donations only |
| Manage research/grants            | Research office  | ⬜     | Post-GA              |
| Manage accreditation evidence     | Quality lead     | ⬜     | Post-GA              |

## 12. Reporting, API and integrations

| Action                               | Persona          | Status | Notes                                 |
| ------------------------------------ | ---------------- | ------ | ------------------------------------- |
| View role-scoped dashboards          | Admin/leadership | 🟡     | One dashboard whose parts follow the person’s permissions; no report builder |
| Run an ad-hoc report                 | Admin            | ⬜     | No reporting service                  |
| Export CSV/XLSX/PDF                  | Admin            | 🟡     | Learners, audit log, attendance, fee chart data, invoices, receipts, report cards; no general export |
| Schedule a report                    | Admin            | ⬜     | No scheduler                          |
| View cross-institution analytics     | Group admin      | ⬜     | No reporting service                  |
| Use the public REST API              | Integrator       | 🟡     | Gateway skeleton; no domain endpoints |
| Subscribe to webhooks                | Integrator       | ⬜     | No integration service                |
| Import/export CSV                    | Admin            | 🟡     | School setup, staff invitations, learners, guardians and marks: import `.xlsx`/CSV, learners export `.xlsx`. Not yet: applications |
| OneRoster/Ed-Fi import               | Integrator       | ⬜     | No adapter                            |
| Google Workspace / Microsoft 365 SSO | IT admin         | ⬜     | No integration                        |
| Moodle/LTI integration               | Teacher          | ⬜     | No integration                        |
| Accounting export                    | Finance          | ⬜     | No integration                        |
| Government EMIS export               | Admin            | ⬜     | No integration                        |
| Biometric/turnstile device feed      | Operations       | ⬜     | No device integration                 |
| Email/SMS delivery                   | System           | 🟡     | Email through a queue with retries and a sent emails list; tenant SMTP; no SMS |
| See sent emails and send failed ones again | Admin | 🔵 | Settings: sent emails list with retry |
| AI assistant/copilot                 | Staff            | ⬜     | Post-GA                               |

## 13. Security, privacy and compliance

| Action                             | Persona    | Status | Notes                                       |
| ---------------------------------- | ---------- | ------ | ------------------------------------------- |
| Enforce MFA for privileged roles   | Security   | 🔵     | Settings › Institution: optional, managers, or all staff |
| Full-strength password hashing     | Security   | 🟡     | **Before production:** Workers Paid plan, then switch 10,000 rounds to 100,000 in `password.ts` |
| Enforce tenant isolation in depth  | Security   | 🟡     | RLS forced on every table that belongs to a school; doctor and CI check; a developer’s database may use the owner role, which bypasses it |
| Pass cross-tenant test suite       | Security   | 🟡     | CI RLS smoke test only; no two-tenant suite |
| Encrypt restricted fields          | Security   | ⬜     | No field encryption                         |
| Rotate secrets/keys                | Security   | 🟡     | Mail key versions supported; internal token rotation tooling missing |
| Record tamper-evident audit events | Security   | 🟡     | Append-only by trigger and grants; no hash chain |
| Export audit evidence              | Auditor    | 🔵     | CSV export from the Audit log page          |
| Handle a data-subject request      | DPO        | ⬜     | No DSAR workflow                            |
| Manage consent/withdrawal          | Guardian   | ⬜     | No consent API                              |
| Enforce retention/legal hold       | Compliance | ⬜     | No retention jobs                           |
| Run a DPIA                         | Compliance | 🟡     | Process defined; no completed DPIA          |
| Pass a penetration test            | Security   | ⬜     | Not scheduled                               |
| Run vulnerability management       | Security   | 🟡     | CI scans planned; not wired                 |
| Handle a security incident         | Security   | 🟡     | Runbooks planned; no drills                 |
| Restore from backup                | SRE        | ⬜     | Runbook includes session/token invalidation; not automated or drilled |

## 14. Working offline, requests and documents

Used by every module. Stage 1 of the [feature roadmap](../roadmap/feature-roadmap.md); the offline rules are in
[ADR-0014](../../adr/0014-offline-first.md).

| Action | Persona | Status | Notes |
| ------ | ------- | ------ | ----- |
| Open and install the app without internet | All | 🔵 | Everybody with work on the pages that open offline, and families; pages about setup, people and settings need internet |
| Read own data without internet | All | 🔵 | Registers, marks, results, timetable, calendar, learners, classes, balances, fee setup, announcements, and the Family page without absences |
| Save changes without internet and send them later | All | 🔵 | Registers, assessments, marks, learners with class, status, guardians and photo, payments, single invoices, new announcements, publishing results |
| See what waits, was sent or was refused | All | 🔵 | Header and Settings › Offline, with the last 50 changes sent; administrators see refused changes in People › Devices |
| Settle a conflict between two changes | Staff | 🔵 | Registers and marks: per learner; learner and guardian details: per field |
| Unlock the app offline on a shared device | All | 🔵 | 6-digit PIN per person and device, works 7 days without contact |
| Clear a lost device | Admin | 🔵 | People › Devices; the data goes the next time the device has internet |
| Allow health notes on a device | Admin | 🔵 | People › Devices, per person and device |
| Collect cash offline with final receipt numbers | Cashier | 🔵 | Numbers set aside per device in Settings › Offline; unused ones are listed in Settings › Numbering |
| Design a request form and its approval steps | Admin | 🟡 | Settings › Requests: kinds with steps by manager, position, role or person, and by amount; no fields of its own yet |
| Send, approve and follow a request | Staff/guardian | 🟡 | Requests: staff, also without internet, with stand-ins and emails; no reminders, and not for guardians yet |
| Give a role for chosen schools only | Admin | 🔵 | People › Members › Change role |
| Arrange the dashboard | Staff | 🔵 | Kept per person |
| Keep documents with an expiry date | Staff | ⬜ | Stage 1, part B |
| Design a letter template | Admin | ⬜ | Stage 1, part B |

## 15. Engineering, delivery and operations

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
| Validate Worker bundles                  | Engineer   | ✅     | Dry-run: gateway, identity, tenant, academic, notification, translation, portal |
| Deploy staging/production from CI         | Engineer   | 🟡     | `deploy.yml` deploys staging after CI, with migrations and a site check; production is not set up |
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

## 16. Cross-level coverage

| Level                | Distinct actions                                                          | Status |
| -------------------- | ------------------------------------------------------------------------- | ------ |
| Early years / creche | Daily diary, naps/meals, ratios, observations, pickup authorisation       | ⬜     |
| Primary              | Class teacher, continuous assessment, guardian communication              | 🟡     |
| Secondary            | Subject teachers, options/streams, terminal exams, transcripts, boarding  | 🟡     |
| TVET                 | Competency-based assessment, workshop hours, trade certification          | ⬜     |
| College / university | Programme registration, credits, GPA/CGPA, academic standing, transcripts | ⬜     |
| Training provider    | Rolling intakes, cohorts, corporate billing, certificates                 | ⬜     |
| Multi-academy group  | Cross-institution reporting, shared services, delegated admin             | ⬜     |

## 17. Definition of done for ticking an action

An action may be marked ✅ only when all of the following exist:

- [ ] API/route implemented with Zod validation.
- [ ] Authorization + tenant isolation tests.
- [ ] Database migration (if stateful) and rollback path.
- [ ] Unit + integration tests.
- [ ] OpenAPI metadata and Swagger UI entry.
- [ ] Audit event for sensitive actions.
- [ ] Failure behaviour (timeout/retry/DLQ) documented.
- [ ] UI flow (if user-facing) with accessibility checks.
- [ ] Tried without internet, or a written reason why it needs a connection.
- [ ] Docs and runbook updated.
- [ ] Verified in a preview/staging environment.

## 18. Next items to tick

The order of features is in the [feature roadmap](../roadmap/feature-roadmap.md). Next:

1. Stage 1, part A: working offline. Built; `pnpm test:offline` tries it in a browser. Next: part B, the shared building blocks.
2. Stage 1, part B: modules, roles per school, and requests with approvals are built. Next: own fields in request forms and reminders, then documents, letters, consent and notifications.
3. Stage 2: staff records and IDs, contracts, leave and staff self-service.

Alongside, before any real school: production environment, the paid plan with full-strength password hashing,
monitoring, a practised restore, and automated browser tests for the main journeys.
