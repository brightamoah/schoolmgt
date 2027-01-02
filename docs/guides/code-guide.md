# Code navigation guide

A map of the Athena monorepo: where things live, how a request flows, and where to make common
changes. Rules that every change must follow are in [`AGENTS.md`](../../AGENTS.md); architecture and
decisions are in the rest of [`docs/`](../README.md).

## 1. Repository layout

```text
apps/
  portal/                 Nuxt 4.7 portal + BFF with Nuxt 5 behaviour (public Worker). Browser talks only to this.
services/                 Nitro Workers. Internal services are binding-only (workers_dev: false).
  gateway/        :3001   Public edge API (stub: health, routing placeholder)
  tenant/         :3002   Host → tenant resolution; institutions (schools) and campuses
  identity/       :3003   Users, sessions, two-step sign-in, people, organogram, audit log
  authorization/  :3004   Stub (Cedar/ReBAC later)
  audit/          :3005   Stub (the audit log lives in identity for now)
  notification/   :3006   Email queue, sent emails, invoice PDFs, tenant SMTP settings
  translation/    :3007   DeepL proxy for `pnpm i18n:sync`
  academic/       :3008   School structure, learners, attendance, marks, fees, schedule, admissions, announcements
packages/
  contracts/              Zod schemas + inferred types shared by every app and service
  database/               Drizzle schema, relations, migrations, client, seed, doctor
  platform/               Runtime-neutral helpers: passwords, secret crypto, internal auth, errors
  domain-kit/             Result type, DomainError, uuidv7()
docs/                     Product, architecture, data, security, API, SDLC, DevOps, ADRs
.github/workflows/ci.yml  Lint, typecheck, test, build, Worker dry-runs, Postgres + RLS job
.github/workflows/deploy.yml  Deploy staging/production by hand or after CI (hosting guide, section 8)
```

Each service has the same shape:

```text
services/<name>/
  nitro.config.ts         Nitro v3, preset cloudflare_module, runtimeConfig (NITRO_* env), dev-only OpenAPI
  wrangler.jsonc          Worker name, bindings, workers_dev: false (internal services)
  scripts/validate-env.mjs  pre-start env check for `pnpm dev`
  src/
    middleware/00.security.ts   security headers on every response, errors included
    middleware/internalAuth.ts  401 for /internal/** without x-athena-internal-token
    plugins/00.validateEnv.ts   fails start when required runtime config is missing
    routes/                     file-based routes; internal API under routes/internal/v1/**
    queries/<schema>/<entity>.ts  every database query (relational API first)
    utils/                      service helpers (db, mail, tokens, …)
    dev/bindings.ts             local file storage for `pnpm dev` (academic, tenant), from `@athena/platform/dev`; never deployed
  test/                         vitest tests (never beside source)
```

## 2. Request flow

```text
Browser ──HTTPS──▶ portal (Nuxt, apps/portal)
                   server/middleware/00.tenant.ts   Host → tenant (cached 60 s)
                   server/middleware/01.session.ts  cookie ↔ identity session re-check (cached 30 s)
                   server/api/**                    validate input, rate-limit, callService()
                        │  service binding (prod) / URL (dev)
                        │  + x-athena-internal-token
                        ▼
                   services/<svc>/src/middleware/internalAuth.ts
                   services/<svc>/src/routes/internal/v1/**   validate input (contracts)
                        │  withTenant(db, tenantId, tx => …)   sets app.tenant_id for RLS
                        ▼
                   services/<svc>/src/queries/**  ──▶ Postgres (Hyperdrive in prod)
```

Key files on this path:

| Concern | File |
|---|---|
| Calling a service (token, client IP, error sanitising) | `apps/portal/server/utils/services.ts` |
| Tenant resolution + cache | `apps/portal/server/utils/tenant.ts` → `services/tenant/src/routes/internal/v1/tenants/resolve.get.ts` |
| Session re-validation | `apps/portal/server/utils/session.ts`, `server/middleware/01.session.ts` → `services/identity/src/routes/internal/v1/auth/session/[id].get.ts` |
| Admin guard | `apps/portal/server/utils/admin.ts` (`requireTenantAdmin`); pages also use `app/middleware/admin.ts` |
| Account (profile, signed-in devices) | `apps/portal/server/api/account/**` → `services/identity/src/routes/internal/v1/account/**` (user resolved from the live session by `utils/accountSession.ts`) |
| Institution settings | `apps/portal/server/api/admin/institution.{get,put}.ts` → `services/tenant/src/routes/internal/v1/tenants/[id]/settings.{get,put}.ts` |
| Settings UI | `apps/portal/app/pages/settings.vue` (route tabs) + `pages/settings/{index,security,preferences,institution,email}.vue`; components in `app/components/settings/` |
| Rate limiting | `apps/portal/server/utils/rateLimit.ts` (`AUTH_RATE_LIMITER` binding) |
| Links in emails | `apps/portal/server/utils/request.ts` (`getTenantAppUrl`) → `services/identity/src/utils/tenantAccess.ts` (`requireTenantOrigin`) |
| Internal auth check | `packages/platform/src/internal.ts` |
| DB client per request | `packages/database/src/client.ts` (`resolveDatabase`, `withTenant`, `setUserContext`) |

## 3. Authentication flows (identity service)

All in `services/identity/src/routes/internal/v1/auth/`; the portal routes with the same names are in
`apps/portal/server/api/auth/`.

| Flow | Identity route | What happens |
|---|---|---|
| Sign in | `login.post.ts` | Open tenant → user by email (dummy hash if unknown) → verified + active → active membership → session row (8 h) → rehash if old parameters |
| Sign up | `signup.post.ts` | Uniform response. New email: invited user + membership + verify link. Verified account: `account_exists` mail. Unverified account: `complete_signup` mail with set-password link (password in the request is discarded) |
| Verify email | `verify-email.post.ts` | Atomic token consume → verify email, activate user and membership |
| Forgot password | `forgot-password.post.ts` | Always `ok`; 3 links / 15 min per user |
| Reset password | `reset-password.post.ts` | Atomic consume → `setUserContext` → new hash, verify + activate, revoke every session in every tenant |
| Change password | `change-password.post.ts` | Live session → verify current → new hash, revoke other sessions everywhere |
| Session check | `session/[id].get.ts` | Unexpired, unrevoked, active user, active membership → live role |
| Logout | `logout.post.ts` | Revoke the session row; portal clears the cookie |

Supporting code: `queries/identity/{users,memberships,sessions,tokens}.ts`,
`utils/authTokens.ts` (issue + throttle), `utils/notify.ts` (mail via notification service),
`utils/tenantAccess.ts`, `utils/requestContext.ts`.

Passwords: `packages/platform/src/password.ts` (PBKDF2-SHA256; 10,000 rounds for
the Workers Free plan, to be switched to 100,000 for production).

## 4. Data layer

| What | Where |
|---|---|
| Table definitions (one file per entity) | `packages/database/src/schema/<schema>/<entity>.ts` |
| Row-level security policy helper | `packages/database/src/schema/shared/tenantIsolation.ts` |
| Relations (defined once) | `packages/database/src/relations.ts` |
| Migrations (generated, plus FORCE RLS) | `packages/database/migrations/*/migration.sql` |
| Client, transactions, tenant/user context | `packages/database/src/client.ts` |
| Demo seed / health check | `packages/database/src/seed.ts`, `src/doctor.ts` |

Schemas (tables that belong to a school are protected by row-level security):

| Schema | Holds | Served by |
|---|---|---|
| `tenant` | Tenants, domains, schools, campuses | tenant |
| `identity` | Users, memberships, sessions, two-step sign-in, roles, invitations, organogram | identity |
| `audit` | The audit log, add only | identity |
| `platform` | Owner console: accounts, sessions, school requests, its own log | identity |
| `notification` | Mail settings, emails | notification |
| `academic` | Years, periods, levels, programmes, subjects, classes, teachers | academic |
| `student` | Learners, guardians, enrolments, houses | academic |
| `attendance` | Registers, records, corrections, absence requests, settings | academic |
| `assessment` | Grading, assessments, marks, results, remarks | academic |
| `scheduling` | School day, timetables, activities | academic |
| `admissions` | Intakes, applications, private links | academic |
| `billing` | Fees, invoices, payments, reminders, number formats, invoice design | academic |
| `communication` | Announcements | academic |

Query style (Drizzle v1 relational API, see AGENTS.md):

```ts
export async function findActiveSession(db: DbClient, sessionId: string, tenantId: string) {
  return db.query.sessions.findFirst({
    where: { id: sessionId, tenantId, revokedAt: { isNull: true }, expiresAt: { gt: new Date() } },
    with: { user: { with: { memberships: { where: { tenantId }, limit: 1 } } } },
  });
}
```

Tenant-scoped work in a route:

```ts
const result = await withTenant(db, input.tenant_id, async (tx) => {
  const token = await consumeAuthToken(tx, { tokenHash, purpose: "password_reset", tenantId });
  if (!token) return null;
  await setUserContext(tx, token.userId); // only after the user is proven
  // …
});
```

## 5. Contracts

`packages/contracts/src/schemas/<domain>/<entity>.ts`, re-exported from `schemas/index.ts`:

| Domain | File | Notable exports |
|---|---|---|
| common | `common.ts` | `emailSchema` (trim + lower-case), `passwordSchema`, `uuidV7Schema`, `apiEnvelopeSchema` |
| identity | `identity/auth.ts` | public request schemas + `…WithTenantRequestSchema` internal variants |
| identity | `identity/session.ts` | login response, `sessionCheckSchema` |
| identity | `identity/membership.ts` | `membershipRoleSchema`, `isAdminRole` |
| notification | `notification/mail.ts` | templates, SMTP host/port rules, settings view |
| tenant | `tenant/tenants.ts` | `tenantSummarySchema`, `tenantStatusSchema`, `isTenantOpen` |
| translation | `translation/translation.ts` | translate request/response |

Routes validate with `readValidatedBody`, `getValidatedQuery` and `getValidatedRouterParams`.

## 6. Portal (apps/portal)

```text
app/
  pages/            thin pages; definePageMeta sets title, width, middleware
  components/<domain>/<name>.vue   used as <DomainName> (e.g. <AuthLoginForm>)
  composables/      useTenant, useTenantBaseUrl, useI18nSeo, usePortalNavigation, …
  layouts/          default, auth, dashboard
  middleware/auth.ts               client redirect to the localised login page
  middleware/permission.ts         sends people without `meta.permission` back to /dashboard
  utils/errorMessage.ts            API error code → apiErrors.<CODE> translation
  pages/academics/  calendar (index), levels, programmes, subjects, classes (tabs in academics.vue)
  pages/people/     members (index), invitations (tabs in people.vue)
  pages/learners/   list (index), profile ([id]); houses live under academics
  pages/settings/   profile, security, preferences, institution, schools, email (tabs in settings.vue)
  pages/auth/accept-invite.vue     invitation landing page
server/
  middleware/       00.tenant, 01.session
  api/              auth/*, account/*, admin/*, academics/*, people/*, institutions, tenant/context, health
  utils/            services, tenant, session, admin, permissions, institutions, academic, rateLimit, request, paths
  plugins/00.validateEnv.ts        NUXT_APP_SECRET, NUXT_INTERNAL_SERVICE_TOKEN, service URLs
i18n/locales/en.json               the only authored locale (fr/es generated)
```

## 6a. School setup (institutions, academics, people)

One tenant (the customer account) can run several **institutions** (schools), each with campuses.
A school has:

- a **type** (pre-school, basic school creche–JHS, primary, secondary/SHS, combined, TVET,
  college, university, training provider);
- an **education system** (`ghana`, `nigeria`, `british`, `american`, `ib`, `francophone`,
  `custom`) and the **stages** it runs (creche, nursery, kindergarten, primary, lower secondary,
  upper secondary, sixth form, tertiary, vocational). Each system names the stages its own way
  (Ghana: KG, Primary/Basic 1–6, JHS, SHS; British: Reception, Year 1–13; francophone: CP–CM2,
  6e–3e, Seconde–Terminale) and suggests levels, end-of-stage exams (BECE, WASSCE, IGCSE,
  Baccalauréat) and, for Ghana/Nigeria senior high, elective programmes;
- **wording** chosen by the school: `level_term` (Class, Grade, Form, Year, Level…),
  `group_term` (Class, Stream, Section, Arm, Form group…) and `subject_term`. `useAcademicTerms`
  reads them, so every academic screen speaks the school's language;
- a Ghana-friendly **profile**: ownership (public, private, mission…), learners (mixed, boys,
  girls), day/boarding, registration number (GES/NaSIA licence, EMIS code) and district.

New schools go through a four-step wizard (`/settings/schools/new`): school → levels (stages,
a naming style per stage, then every name, code and exam editable before saving) → wording and
calendar → profile and contact. The catalogue only suggests; nothing is hard-coded per country.

| Piece | Where |
|---|---|
| Tables | `tenant.institutions`, `tenant.campuses`, `academic.*` (years, periods, levels, programmes, courses, class_groups, class_teachers), `identity.invitations`; all RLS-forced |
| Migrations | `20261221124943_setup_foundation` (tables, RLS, grants to `athena_app`), `20261222001137_school_systems` (education system, stages, wording, profile, level stage and exam) |
| Permissions | `packages/contracts/src/schemas/identity/permissions.ts` (section 6f); checked in the portal (`requirePermission`) and again in identity for people routes |
| Education systems | `packages/contracts/src/schemas/academic/systems.ts`: `stageCatalog`, `suggestLevels`, `suggestProgrammes`, `defaultStages`, `defaultVocabulary`; `suggestCalendarStructure` in `tenant/institutions.ts` (Ghana SHS → semesters, basic → terms); tests in `services/academic/test/systems.test.ts` |
| Level and programme creation | `levels/template` and `programmes/template` take the confirmed drafts (`academic/drafts.ts`) |
| Terms and vacations | `contracts/.../academic/periodPlan.ts`: `planPeriods` suggests the dates, `findRoomForPeriod` finds the place for one more term. A break is not stored: `breakLength` counts the school days between two terms and `startAfterBreak` is its opposite, so dates and breaks always agree. `yearForm.vue` is the one form for new and existing years, with `breakField.vue` for each break. `PUT years/:id` saves the year with all its terms in one transaction (`saveYearPeriods`) and refuses when somebody else changed the terms meanwhile. The year is the outer limit, set separately from its terms |
| Who teaches what | `contracts/.../academic/teachers.ts`: `usualTeachingMode()`, `teachesCourse()`, `usualTeacher()`. Tables `academic.teachers` and `teacher_subjects`; service `utils/teachers.ts`; `pages/academics/teachers.vue`, `useTeachers()` |
| Why a delete is refused | `recordInUse()` in `services/academic/src/utils/errors.ts`; `middleware/recordInUse.ts` covers every other blocked delete |
| Setup UI | `pages/settings/schools/{index,new}.vue`, `components/schools/{levelPlanner,wordingFields,profileFields,contactFields,schoolForm}.vue`, `composables/useSchoolForm.ts`; Academics › Levels reuses the planner in `components/academics/levelSetup.vue` |
| Institutions API | `services/tenant/src/routes/internal/v1/institutions/**` |
| Academic API | `services/academic/src/routes/internal/v1/academic/**` |
| People API | `services/identity/src/routes/internal/v1/people/**` |
| Portal proxy | `apps/portal/server/api/{institutions.get.ts,admin/institutions,academics,people,auth/invitation}` |
| Current school | `useCurrentInstitution()`: cookie `athena_institution`; every academic call sends `institution_id` and the portal checks it belongs to the tenant (`requireInstitution`) |

**Teachers.** A level is taught by a **class teacher** (every subject; usual up to primary) or by **subject teachers** (usual from
lower secondary); schools can change it per level. In the second case the class teacher keeps registers, remarks and any subject
nobody was given. Ask `teachesCourse()`, never the lists, whether somebody may teach a subject. Lists of teachers to choose from
come from `useTeachers()`, which leaves out staff who do not teach.

Cross-service ids (`institution_id`, `campus_id`, `user_id`) are stored by value with no foreign
key; the owning service validates them.

## 6b. Learners, guardians and enrolment

Learner records belong to the planned **student-service**; until it exists they live in the
`student` PostgreSQL schema and are served by academic-service under `/internal/v1/student/**`
(enrolment needs the class and year rows academic-service owns, in the same transaction).

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/student/` — `learners.ts` (learners, admission_counters), `guardians.ts` (guardians, learner_guardians), `enrolments.ts`, `houses.ts`, `schema.ts` (schema + enums); all RLS-forced |
| Migration | `packages/database/migrations/20261222002814_learners` (FORCE RLS + `athena_app` grants on `student`) |
| Contracts | `packages/contracts/src/schemas/student/` — `learners.ts`, `guardians.ts`, `enrolments.ts`, `houses.ts`, `phone.ts` (`normalisePhoneNumber`) |
| Permissions | `learners.view` (teachers, assistants, bursars, nurses, wardens, counsellors…), `learners.manage` (admins, principal, registrar, admissions officer) |
| Service routes | `services/academic/src/routes/internal/v1/student/**` |
| Queries | `services/academic/src/queries/student/{learners,guardians,enrolments,houses}.ts` |
| Rules (pure, tested) | `utils/enrolmentRules.ts` (capacity, closed year, one active enrolment, status changes), `utils/admissionNumbers.ts` |
| Portal proxy | `apps/portal/server/api/learners/**` via `studentRequest` (`server/utils/learners.ts`) |
| Portal UI | `pages/learners/index.vue` (list), `pages/learners/[id].vue` (profile), `pages/academics/houses.vue`, `components/learners/*` (learner form, guardian fields/form, status, enrolment, class roster, house form) |

Rules worth knowing:

- **Admission numbers**: blank → `<school code>/<year>/<0001>` from `student.admission_counters`
  (one upsert per number, so concurrent admissions never collide); typed numbers must be unique per
  school. The portal adds the school code from the tenant service, never from the browser.
- **Guardians** are tenant-wide and reused across siblings: the form looks a phone up
  (`GET /api/learners/guardians/lookup`) and offers to link the existing guardian. Phones are
  stored in E.164; local numbers are read using the school's country (Ghana when unknown).
- **Health notes** (`medical_notes`, `special_needs`) are only returned when the portal sends
  `include_health=true`, which it does for `learners.manage` only; lists never include them.
- **Enrolment**: one active row per learner per academic year (partial unique index). Enrolling
  locks the class row, checks the class and year belong to the school, the year is open, the class
  is active and has room (`CLASS_FULL` unless `override_capacity`). Moving class closes the row as
  `moved` and opens a new one; leaving statuses close the active row (graduated → completed).
- **Vocabulary**: the UI uses `useAcademicTerms()` (Class/Stream in Ghanaian basic schools,
  Form/Class in SHS…); exam index fields appear for levels with an `external_exam` (BECE, WASSCE),
  houses and day/boarding only when the school has houses or offers boarding.

## 6c. Attendance (class registers)

Registers belong to the planned **attendance-service**; until it exists they live in the
`attendance` PostgreSQL schema and are served by academic-service under `/internal/v1/attendance/**`
(a register needs the class, year and enrolment rows academic-service owns).

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/attendance/` — `registers.ts` (registers, records, corrections), `settings.ts` (per-school rules), `schema.ts` (schema + enums); all RLS-forced |
| Migration | `packages/database/migrations/20261222142237_attendance` (FORCE RLS + `athena_app` grants on `attendance`) |
| Contracts | `packages/contracts/src/schemas/attendance/` — `registers.ts`, `reports.ts`, `settings.ts`, `rules.ts` (`summariseMarks`, `registerDateProblem`, `localDate`, `sessionsFor`) |
| Permissions | `attendance.take` (teachers and assistants: their own classes), `attendance.view` (counsellors, wardens, auditors: every class, read-only), `attendance.manage` (admins, principal, registrar: any class, any day, register settings) |
| Service routes | `services/academic/src/routes/internal/v1/attendance/**` (`day`, `register` GET/PUT, `reports/class`, `learners/[id]`, `settings` GET/PUT) |
| Queries | `services/academic/src/queries/attendance/{registers,settings,calendar}.ts` |
| Logic | `utils/attendance.ts` (context, save, day, reports), `utils/attendanceRules.ts` (pure, tested) |
| Portal proxy | `apps/portal/server/api/attendance/**` and `server/api/learners/[id]/attendance.get.ts` via `attendanceRequest` (`server/utils/attendance.ts`) |
| Portal UI | `pages/attendance.vue` (tabs), `pages/attendance/index.vue` (the day), `pages/attendance/register.vue` (take a register), `pages/attendance/reports.vue`, `pages/settings/attendance.vue`, `components/attendance/*`, learner profile "Attendance" tab, dashboard "Registers today" |

Rules worth knowing:

- **Who decides scope**: the portal turns the live role into an actor (`actor_user_id`,
  `actor_scope` `all` | `assigned`, `actor_can_manage`); the service checks `assigned` actors
  against `academic.class_teachers` on every read and write.
- **Today is the school's day**: the portal computes `today` with `localDate(institution.timezone)`
  and sends it; nobody marks a future day, teachers only `edit_window_days` back, managers any day
  of a year that is not closed. Weekends need `weekend_registers`.
- **Registers per day**: `once` → one `daily` register; `twice` → `morning` and `afternoon`
  (common in Ghanaian basic schools). Old registers of another session stay readable.
- **Roster on a date**: enrolments that started on or before the date and had not ended by then,
  so old registers keep the learners who were there.
- **Saving** (`PUT register`) is one transaction: the client sends the `version` it loaded
  (`REGISTER_CHANGED` when someone saved first; the page then combines both, section 6r), submitting needs a mark for everyone
  (`REGISTER_INCOMPLETE`), and changing a submitted mark needs `correction_reason`; every such
  change is kept in `attendance.corrections`.
- **Counting**: present/late/remote attend; excused/sick/suspended are authorised absences;
  absent is unauthorised; `not_expected` is left out. Reports use submitted registers only and
  flag learners at or below the school's `low_attendance_percent`.

## 6d. Dashboard (one request)

The dashboard loads with **one browser request**, `GET /api/dashboard?institution_id=…`
(`apps/portal/server/api/dashboard.get.ts`). The portal checks the member's permissions, then calls
the services **in parallel**, one call each, asking only for what the member may see:

| Section | Service call | Who |
|---|---|---|
| `profile`, `devices` | identity `/internal/v1/account/profile`, `/account/sessions` | everyone |
| `institution`, `mail` | tenant `/tenants/:id/settings`, notification `/mail/settings` | admins |
| `school` | academic `/internal/v1/dashboard` — academic summary, learners (with counts per level and sex), attendance today and a 14-day trend, all in **one transaction** (`utils/dashboard.ts`) | `academics.view`, `learners.view`, attendance permissions |
| `people` | identity `/internal/v1/people/counts` — staff, guardians, learner accounts, pending invitations and the newest four, in one aggregate | `people.view` |

**All schools together** (`components/dashboard/allSchools.vue`) replaces these sections when a tenant administrator chooses
"All schools" in the header. `GET /api/dashboard/schools` asks academic for each school at the same time, with that
school's own date and currency. Amounts in different currencies are never added up, and a school that fails is named.

A failing service blanks only its section and is listed in `failed`; the page shows a warning
with a retry. On the client, `pages/dashboard.vue` calls `provideDashboard()` and every widget in
`components/dashboard/` reads the same result with `useDashboard()` — widgets never fetch, so the
whole page renders in one step. Lines use Nuxt UI's `UChart`, every bar chart `components/chart/bars.vue` and every donut or pie
`components/chart/share.vue`, which adds the legend with values. `UChart` leaves out names that would touch each other, so `<ChartBars>`
slants them instead (`planChartLabels()` in `app/utils/chartLabels.ts`): 40, 60 or 90 degrees, whatever the width needs.
Names longer than 16 characters are shortened under the chart and complete in the tooltip.

A part of a chart opens what is behind it: learners and people open their list with the filter in the address
(`/learners?level=…&sex=…&status=…`, `/people?group=…`), a class its register, and fees `<FeesBreakdown>`
(`GET billing/breakdown`, `pageBreakdown()`), whose entries add up to the value in the chart.

### Setting up a school from Excel

`/setup` reads one workbook with the school, campuses, years, terms, levels, programmes, subjects, houses,
classes, staff and learners. `/setup?list=levels` does the same for one list; the "Import from Excel" buttons
(`<SetupImportButton list="…">`) open it.

| Piece | Where |
|---|---|
| Sheets and rules | `app/utils/setupSheets.ts`: `setupSheets` (columns), `setupCells()` (what the school has), `planSetup()` (new, changed, same or needs fixing). Tested |
| Writing `.xlsx` | `app/utils/workbookWriter.ts` (no package): required headings in the school's colour, dropdowns, red and yellow checks. Dates are real date cells (`dd/mm/yyyy`), so Excel online shows its calendar. `locked` protects filled cells without greying them (only in the all-in-one file, without a password) |
| Finding a sheet in a file | `app/utils/sheetTable.ts`; the hidden row 5 holds `sheet.column`, so headings may be renamed or translated |
| Saving | `app/composables/useSetupImport.ts`, through the same routes as the pages, so permissions and the audit log apply. Tested |
| What the school has | `server/api/setup/index.get.ts`, one request |

- **Staff join the school the file belongs to.** The Schools column of the Staff sheet is only for other schools: one from the
  list, several with commas, or "All schools". `planSetup()` writes the file's own school as `LATER`, because a new school has no
  id yet, and saving replaces it. People who are here already keep their role and schools; the review says when they differ.
- **Order matters.** A sheet only refers to sheets before it in `setupKeys`, and a test checks this. Dropdowns read
  the other sheet live: `list: { sheet: "levels", column: "name" }`.
- **Codes identify entries** (a name for years and terms, an email for staff). Nothing is ever deleted.
- **A new column** goes into `setupSheets` with its label in `en.json`; the file, the preview and saving follow.
  Then run `pnpm samples`: the test schools in `docs/testing/test-data` are made from the same columns.

### Import, export and moving to the next year

| Piece | Where |
|---|---|
| Contracts | `schemas/student/importing.ts` (limits, `blocksImport()`), `schemas/student/yearMove.ts` |
| Service | `utils/learnerImport.ts`, `utils/yearMove.ts`; routes `student/learners/import/**`, `student/learners/export`, `student/year-move/**`, `academic/classes/copy` |
| Reading files | `app/utils/workbook.ts` (`.xlsx` and CSV to rows, without a package), `app/utils/learnerSheet.ts` (rows to learners, tested) |
| Portal | `pages/learners/import.vue`, `components/learners/importTable.vue` and `importReview.vue`, `pages/learners/year-move.vue`, `app/utils/yearMove.ts` |

- **The file never leaves the browser.** The page reads it, checks each row with the contract
  (`newLearnerSchema`) and sends learners, not files. The service checks everything again.
- **Batches of 50, each all or nothing.** Rows with a typed admission number go first, so a generated number
  never takes one the file still needs. After a failure the page checks again, so nothing is added twice.
- **A file can be imported again.** A row with the admission number of the same person updates what differs:
  details, guardians and class (`utils/learnerUpdateRules.ts`, tested). The number itself never changes, empty
  cells change nothing, and a value the page filled in itself (`defaulted`) changes nothing either. The number of
  someone else is a clash and is never overwritten.
- **Previews do not lock.** `findImportIssues()` locks the classes only when it saves.
- **Guardians are shared** when the phone number and the name are both the same.
- **Export uses the import's columns**, so a file can be edited and read back. Health notes are left out.
- **Learners move only after the last term has ended**; earlier they would vanish from registers and mark
  sheets. Each class moves in one transaction.

## 6e. Assessment and report cards

Lives in the `assessment` PostgreSQL schema, served by academic-service under
`/internal/v1/assessment/**` until a dedicated assessment-service exists.

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/assessment/` — schemes and bands, settings, level overrides, components, assessments, marks and corrections, publications, subject results, report remarks; all RLS-forced |
| Migration | `packages/database/migrations/20261222165240_assessment` |
| Contracts | `packages/contracts/src/schemas/assessment/` — `rules.ts` holds the presets (WASSCE, BECE, standards-based, letters, GPA) and all calculations (pure, tested) |
| Permissions | `assessment.enter` (class teachers), `assessment.view` (read-only), `assessment.manage` (schemes, publishing, any class) |
| Service | `services/academic/src/utils/assessment*.ts`, `queries/assessment/*` |
| Portal | `server/api/assessment/**`, `pages/assessment/**`, `pages/settings/assessment.vue`, `components/assessment/*` |

Rules worth knowing:

- **A class prints at once** on `/report-cards` (`loadClassReportCards`), with the same numbers as the single card.
- **Totals**: components have weights that add up to 100. Absent and incomplete count as zero, exempt
  is left out; a component without marks scales the others up and the subject is shown as incomplete.
- **Schemes** used by published results are never edited: an edit creates the next version.
- **Publishing** freezes a class's results for the term and locks its marks. Mark saves, publishing
  and reopening all lock the class row first, so frozen results always match the marks.
- **Corrections**: changing a mark on a published assessment needs a reason and is kept.
- **Subject teachers** (`academic.subject_teachers`) enter marks for their subject in that class only;
  class teachers can enter every subject. The rule is `canWriteSubject` in `utils/assessment.ts`.

## 6f. Roles and permissions

Permissions are fixed in code (`permissions.ts`); **roles are data**. A member has one built-in role
and any number of the school's own roles, and may do what any of them allows.

| Piece | Where |
|---|---|
| Tables | `identity.roles` (own roles, and changed defaults marked by `system_role`), `identity.role_assignments` |
| Rules (pure, tested) | `packages/contracts/src/schemas/identity/permissions.ts`: catalogue, defaults, dependencies, `canAssignRole`, `coversPermissions` |
| Service | `services/identity/src/routes/internal/v1/people/{roles,members}/**` |
| Portal | `pages/people/roles.vue`, `server/utils/permissions.ts`, `middleware/permission.ts`, `usePermissions()` |

- A tenant admin always has everything; the role cannot be reduced, and the last one cannot be removed.
- Nobody can create, give or take away a role with access they do not hold (`ROLE_EXCEEDS_ACCESS`).
- Permissions travel with the live session check, so a change applies within 30 seconds.
- **Schools of a member:** `identity.memberships.institution_ids`. Roles and permissions count only there; a tenant administrator
  has every school. One person has the same roles in all of their schools.
  1. Identity works out the schools with the live session check (`services/identity/src/utils/schools.ts`).
  2. The portal keeps them for the request (`server/utils/schoolScope.ts`) and sends them with every call
     (`x-athena-schools`). `requireInstitution()` answers 404 for another school.
  3. The database hides the other schools' rows (`school_scope` policy), so a forgotten check shows nothing.
  4. Settings of the whole organisation, email, roles and the audit log need every school (`requireEverySchool()`).
  5. A device removes what it kept of a school somebody lost (`lib/device/answers.ts`).
- Families are not limited by school: they see the learners they are linked to (6i).
- The header menu is `components/app/schoolMenu.vue`; the choice lives in `useCurrentInstitution()`.
- **New permission:** add it to the catalogue, to the default roles, to the labels in `en.json`, then
  call `requirePermission` in the portal route.

## 6g. Fees and billing

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/billing/`: fee structures and lines, invoices and lines, payments, allocations, number counters |
| Rules (pure, tested) | `services/academic/src/utils/billingRules.ts`; money helpers in `contracts/.../billing/money.ts` |
| Service | `utils/billing.ts`, `queries/billing/*`, routes `internal/v1/billing/**` |
| Portal | `server/api/fees/**`, `pages/fees/**`, `components/fees/*` |

- Amounts are whole minor units (pesewas, cents), never decimals. Use `MoneyInput` and `formatMoney`.
- Invoices are cancelled and payments reversed; nothing is deleted.
- Payments settle the oldest invoice first; the rest is credit, used by the next invoice.
- Every change locks the learner row, and `request_id` makes a repeated submit return the first payment.

**Invoice design and export**

| Piece | Where |
|---|---|
| Table | `billing.invoice_designs`, one row per institution. No row means `DEFAULT_INVOICE_DESIGN` (`contracts/.../billing/designs.ts`) |
| Service | `utils/invoiceDocuments.ts`, routes `billing/invoice-design`, `billing/invoices/export`, `student/family/learners/[id]/invoices` |
| Portal | `pages/settings/invoices.vue` (`finance.manage`), `pages/invoices.vue` (export), `components/fees/{invoiceSheet,sheetFrame,designForm}.vue` |

- The export page uses the `document` layout: no menus, one sheet per page. `<AppPdfActions>` makes the PDF
  (section 6q). Up to 100 invoices go in one file.
- Staff need `finance.view`. Families only get learners whose fees they may see, without staff reasons.
- An invoice is drawn twice: `invoiceSheet.vue` on screen and `services/notification/src/utils/pdf/invoice.ts` for
  emails. Change both together. To add a layout, also extend `invoiceLayoutSchema` and `billing.invoice_layout`.
- A receipt uses the layout, colours, logo and contact details of the invoice design, and its own paper size
  (`receipt_paper_size`). It is drawn twice too: `receipt.vue` on screen and `services/notification/src/utils/pdf/receipt.ts`
  for emails. Change both together. The PDF shrinks a little to stay on one page, and an 80 mm roll is as long as the receipt.
- `amountColors()` gives the colours of paid and owed amounts: the school's own, or green and red.

**Numbering**

| Piece | Where |
|---|---|
| Format | `contracts/.../billing/numbering.ts`: `formatDocumentNumber()`, `numberPatternProblem()`, the defaults |
| Tables | `billing.number_formats` (one row per institution and kind) and `billing.number_counters` (year 0 when counting never starts again) |
| Service | `utils/billingNumbers.ts`, route `billing/numbering` |
| Portal | `components/settings/numberingForm.vue` and `numberPatternBuilder.vue` on Settings › Numbering, routes `/api/admin/numbering` |

- Always get numbers from `takeNumbers()` inside the transaction that saves the invoice. It locks the counter and
  skips numbers that were used before.
- Existing invoices keep their numbers.

## 6h. Admissions

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/admissions/`: intakes, levels with places, applications, history, private links, counters |
| Status rules | `applicationMoves` in `contracts/.../admissions/applications.ts` |
| Service | `services/academic/src/utils/admissions.ts`, routes `internal/v1/admissions/**` |
| Portal (public) | `pages/admissions/{apply,track}.vue`, `server/api/admissions/**` (rate limited) |
| Portal (staff) | `pages/applications/**`, `server/api/applications/**` |

- A family follows its application through a private link. Only the hash of the token is stored, and
  the token sits after `#` in the address, so it never reaches server logs.
- Staff never receive the token; internal notes are never sent to the family.
- Enrolling creates learner, guardian and class place in one transaction.

## 6i. Family access

| Piece | Where |
|---|---|
| Link | `student.guardians.user_id` and `student.learners.user_id`. **This link is the only thing that gives access**, not the role |
| Invitation | `POST people/family-access` in identity; the invitation carries `subject_type` and `subject_id`, and accepting it sets the link |
| What families see | `services/academic/src/utils/family.ts`: published results, attendance, fees; staff notes and unpublished remarks are removed there |
| Portal | `pages/family.vue`, `server/api/family/**`, `server/api/learners/access.*` |

Fees are shown to the primary contact and fee payers only. Staff who are parents get the same page.

## 6j. School logo, learner photos and private files

| Piece | Where |
|---|---|
| Storage | Private R2 bucket, bound as `FILES` to tenant-service (logos), academic-service (photos) and notification-service (small copies of the logo for invoice emails, `tenants/<id>/mail/`) |
| Database | `tenant.tenants.logo_url` holds an `r2://files/tenants/<id>/branding/<uuid>.webp` reference; a check constraint refuses anything else |
| Service | `services/tenant/src/utils/logo.ts`, routes `internal/v1/tenants/[id]/logo` |
| Portal | `server/api/admin/logo.*` (change it, needs `settings.manage`), `server/api/branding/logo.get.ts` (view it), `server/utils/logoLink.ts` |

Learner photos follow the same pattern: `student.learners.photo_ref`, `services/academic/src/utils/photos.ts`,
routes `student/learners/[id]/photo`, and in the portal `server/utils/photos.ts` and
`components/learners/{avatar,photoField}.vue`. Shared checks are in `packages/platform/src/files.ts`.

- Photos have **no signed links**. Staff need `learners.view` to see one and `learners.manage` to change it;
  families see only learners linked to their account. The browser gets `photo_version`, never the reference.
- Show photos with `<LearnersAvatar>`. A bare `UAvatar` goes through `@nuxt/image`, which fetches without
  the person's session and fails.
- The bucket has no public address, and the reference never leaves the server.
- Viewing needs a session at that school, or the signed link the portal puts in the page. The link is
  tied to the school and expires after 6 to 12 hours. The sign-in page needs it, so **anyone who opens a
  school's sign-in page can see its logo**. Never use signed page links for private documents.
- The file type is read from its bytes. SVG is refused because it can carry scripts.

## 6k. Page tools (refresh, search, ordering, guards)

| Piece | Where |
|---|---|
| Refresh button | `components/app/refreshButton.vue`, `composables/usePageRefresh.ts`, `utils/refreshCooldown.ts` |
| Unsaved changes | `composables/useUnsavedChanges.ts` |
| Page search and shortcuts | `components/app/pageSearch.vue` |
| Drag and drop | `components/form/sortableList.vue`, `components/form/dragHandle.vue`, `utils/moveItem.ts` |
| Shrinking sidebar logo | `components/app/scrollWatcher.vue`, used in `layouts/dashboard.vue` |
| Route guards | `middleware/auth.ts`, `guest.ts`, `permission.ts`, `admin.ts`, `familyHome.ts` |

- **Fresh data:** `utils/fetchCache.ts` shows cached data at once. `plugins/freshData.client.ts` notices every
  successful change sent to `/api`, and `utils/freshness.ts` decides what is out of date: anything loaded before
  the last change, or more than a minute ago. That is loaded again in the background, never while a form has
  unsaved changes.
- **Filters:** `composables/useCachedFetch.ts` keeps one answer per key and gives a page only the answer for its
  current filters, so a new filter shows a skeleton and one used before shows at once.
- **Related data:** after a save, `utils/relatedData.ts` loads what other pages keep of the same or a related area
  again (at most 12 requests, 3 at a time). `ALSO_CHANGES` says which areas belong together.
- **Choosing learners:** `composables/useLearnerChoices.ts` gives a select menu every learner of the school, searched in
  the browser. It shares its rows with the Learners page. Never ask the server for a few learners at a time in a menu.
- **Long lists:** `composables/usePagedList.ts` with `utils/pagedList.ts`. The server sends 200 rows, the table shows
  20 per page, and page 8 of 10 asks for the next 200. Search and sorting run in the browser. The server is asked
  when a search starts before every row is loaded; sorting first loads the rest, up to 2,000 rows.
- The two-minute wait is per page and kept in the `athena-refresh` cookie, so the server already renders
  the button as inactive. It is a courtesy limit in the browser, not a security control.
- `guest` covers sign-in, sign-up and forgot-password. Reset, verify and invitation pages stay open to
  signed-in people because they are opened from email links.
- Signing out loads the sign-in page afresh, so no data stays in memory for the next person.
- `plugins/devSearchShortcut.client.ts` only runs in development, where Nuxt DevTools also uses Ctrl+K.

### Dates

Dates on screen are day first (`26/12/2026`) in every language, through `shared/utils/dates.ts`; the portal's
toasts use the same functions. `UApp` gets the matching Nuxt UI language in `app.vue`, which also makes the
date fields day first. Exported files keep `2026-12-26`.

### Confirmations and instant changes

| What | Where |
|---|---|
| The dialog | `app/components/app/confirmDialog.vue`, opened with `useConfirm()` |
| Asking before an edit is saved | `useConfirmSave()` in `app/composables/useConfirm.ts` |
| Showing a change before it is saved | `useOptimistic()`; it undoes the change when saving fails |
| Wording | `confirm.*` and `placeholders.*` in `en.json` |
| Grading schemes | `app/components/assessment/schemeCard.vue` (swatches), `schemeDetails.vue` (every grade) and `gradeScale.vue` |
| Tables | `app/components/app/dataTable.vue`, `tablePagination.vue`; column helpers in `app/utils/table.ts` |
| Data that failed to load | `app/components/app/loadError.vue` |

### Drafts of unfinished forms

| What | Where |
|---|---|
| Saving and restoring | `app/composables/useDraft.ts`: saves 2.5 seconds after the last change, and at once in this tab |
| Words on the form and on the page | `app/components/form/draftStatus.vue`, `draftNotice.vue` (shown in `#page-notices` of the dashboard layout) |
| Routes | `server/api/drafts/[name].{get,put,delete}.ts`, `server/utils/drafts.ts`; rules in `packages/contracts/src/schemas/portal/drafts.ts` |
| Storage | Workers KV, binding `DRAFTS`; on your computer, files in `apps/portal/.data/drafts` |

A draft belongs to one person in one school and is deleted after 30 days. `<FormBatchModal>` needs a
`draft` name, so every add-many form has one.

### The same action for many

| What | Where |
|---|---|
| Choosing people | `app/components/learners/audiencePicker.vue`; the choice is `learnerAudienceSchema` or, in an address, `audienceQuerySchema` (`packages/contracts/src/schemas/student/audience.ts`) |
| Invoices | One request, one transaction: `billing/invoices/bulk*.post.ts` in the academic service |
| Invitations | One request, one transaction: `inviteMany()` in `services/identity/src/utils/invitations.ts`, for staff (`POST people/invitations`) and guardians (`POST people/family-access-bulk`). It answers who was refused; `sendAuthMails()` queues the emails after the answer |
| Decisions, publishing results | `app/composables/useBulkRun.ts` calls the single route once each, so every one is checked and in the audit log; `components/app/bulkProgress.vue` lists those refused |
| Chosen rows | `createSelectColumn()` in `app/utils/table.ts` and `<AppSelectionBar>` |
| Limits | 50 staff or 1,000 guardians in one request; `BULK_RATE_LIMITER` for routes the runner calls once each |

### ID cards

`components/learners/{idCard,qrCode,idCardOptions}.vue`, printed by `pages/id-cards.vue` (60 a page). The QR code
holds only the address of the learner's record, which needs a sign-in and `learners.view`.

### Toasts

| What | Where |
|---|---|
| Wording | `toasts.done` (one per audit action) and `toasts.failed` in `en.json` |
| Added to answers and errors | `server/middleware/00.answers.ts`, `server/utils/toast.ts` |
| Choosing between outcomes | `setToast(event, "published")` in the route; `setToast(event, null)` for none |
| Shown by | `useApiAction().run()` or `useServerToast()` |

The language comes from the `athena_locale` cookie, then the browser. A failed request says what did
not happen (title) and why (`apiErrors.<CODE>`). Facts for the message (a name, dates, what uses the
record) come from the service as `data.params` and are written in the reader's language by
`server/utils/toast.ts`.

## 6l. Schedule (activities and timetables)

| Piece | Where |
|---|---|
| Tables | `packages/database/src/schema/scheduling/`: school days, slots, lessons, activities |
| Public holidays | `suggestHolidays` in `contracts/.../scheduling/holidays.ts` (Ghana). `loadActivities()` in `services/academic/src/utils/holidays.ts` puts a year's known holidays on the calendar the first time the year is read, once per school and year (`scheduling.holiday_years`), so read the calendar with it, never with `listActivities()`. Dates announced later, such as the Eids, are added in `components/schedule/holidaysForm.vue` |
| Weekends, holidays and vacations | `closure` in `components/schedule/weekGrid.vue` and `pages/schedule/activities.vue`; icons in `utils/schedule.ts` |
| Rules (pure, tested) | `packages/contracts/src/schemas/scheduling/rules.ts` |
| Service | academic: `utils/schedule.ts`, `queries/scheduling/*`, routes `internal/v1/schedule/**` |
| Portal | `pages/schedule/{index,activities,timetable,day}.vue`, `components/schedule/`, `components/family/schedule.vue` |

- `components/schedule/weekGrid.vue` draws both layouts (`useTimetableLayout()`, a cookie); `lessonCell.vue` is one
  square of either. The strength of the colours is `--tone-tint` in `main.css`.
- Drag and drop: `useTimetableDrag()` (mouse, touch and pen) says what was dropped where; `utils/timetableMoves.ts` (tested)
  works out the move or the clash. Moves are kept with the other unsaved changes. Shift and the arrow keys do the same.
- A subject's colour is `generateColor()` of its id (`subjectTone()`), as for avatars, so it looks the same in
  every view, theme and on paper. Lessons use `bg-tone-solid` with `text-ink-highlighted`.
- `changeTimes()` in `app/utils/schoolDay.ts` moves the rest of the school day when one time or duration changes. The class
  last opened in Timetables is kept per school in the `athena_timetable_class` cookie.
- Anyone with `academics.view` sees the week and activities; `schedule.manage` edits them.
- A term's timetable is a draft until it is published. Teachers and families only see published ones.
- A teacher or room cannot be in two lessons at once, also across the schools of one tenant.
- Families see only their child's class, and only activities meant for families or that class.

## 6m. Organogram

| Piece | Where |
|---|---|
| Table | `packages/database/src/schema/identity/positions.ts`: a position, who it reports to, and its holders |
| Service | identity: `queries/identity/positions.ts`, routes `organisation/positions/**` |
| Portal | `pages/organisation.vue`; `components/organisation/directory.vue` (folders) and `chart.vue` (tree); `utils/positionTree.ts` |

- Permissions: `organisation.view` and `organisation.manage`. A position never gives access to anything;
  roles do.
- A position cannot report to itself or to anyone below it.

## 6n. Audit log

| Piece | Where |
|---|---|
| Actions and areas | `packages/contracts/src/schemas/audit/events.ts` |
| Recording changes | `apps/portal/server/middleware/00.answers.ts` and `server/utils/auditLog.ts`, after every successful change |
| Recording sign-ins | identity: `utils/audit.ts` |
| Table | `audit.events`. Triggers refuse updates and deletes; `athena_app` may only read and add |
| Reading | `pages/audit.vue`, permission `audit.view` |

- Portal events are best effort: if saving one fails, the change stands and the failure is logged.
- It has no hash chain, so a database owner who removes the triggers could still alter it.

## 6n-2. The owner console and new schools

| Piece | Where |
|---|---|
| Its own address | `NUXT_CONSOLE_URL`; `console.localhost:3000` in development. `apps/portal/server/utils/console.ts` (`guardConsole`) decides what answers there, and hides `/api/platform/**` everywhere else |
| Accounts, sessions, requests, log | Schema `platform`, opened only by `withConsole()` in `packages/database/src/client.ts` |
| Checks | identity: `requireOperator` in `utils/console.ts` on every route; portal: `server/utils/console.ts` |
| Cloudflare Access | `apps/portal/server/utils/cloudflareAccess.ts` (hosting guide 6.8) |
| Routes | identity: `routes/internal/v1/platform/**`; portal: `server/api/platform/**` |
| Asking for a school | `pages/request-school/**`, `server/api/school-requests/**` → identity `utils/schoolRequests.ts` |
| Creating a school | identity `utils/platform.ts` (`provisionSchool`), used by both "Create school" and "Approve" |
| The system's own address (no school) | `apps/portal/server/utils/systemAddress.ts`, `app/middleware/school.global.ts` (which pages work without a school); `athena.localhost:3000` in development |
| Finding a school (`/find-school`, `?tid=`) | `apps/portal/server/utils/schoolLink.ts`, `server/api/schools/search.get.ts` → `services/tenant/src/routes/internal/v1/tenants/search.get.ts` |
| Page for an address without a school | `server/middleware/00.tenant.ts` → `app/plugins/addressError.server.ts` → `app/error.vue` |
| Short names and addresses | `packages/contracts/src/schemas/platform/schools.ts`, plus `NITRO_SCHOOL_HOST_SUFFIX` in identity |
| Screens | `pages/console/**`, `components/{console,platform}`, layouts `console` and `consoleSignIn`, middleware `console` |

- The school, its address and the invitation are saved in one transaction, so a refusal leaves nothing behind.
- Identity writes `tenant.tenants` and `tenant.domains` here, because the invitation must be part of that transaction.
- What happens in the console is saved in `platform.events`, which the app can add to but not change. The new
  school's own audit log gets its creation too.
- Sessions last four hours, or 30 minutes without use, and are checked in the database on every request. The browser
  never gets the session's ID outside the sealed cookie.
- Changes to the team need a fresh authenticator code, and nobody can change their own access.
- `identity.platform_admins` is no longer used. Drop it in a later migration.

## 6o. Two-step sign-in

- Service: identity `utils/{totp,twoFactor}.ts`, `queries/identity/twoFactor.ts`, routes
  `account/two-factor/**` and `auth/two-factor`. Screens: `components/account/twoFactor.vue`,
  `components/auth/secondStep.vue`.
- A correct password returns a short-lived challenge, not a session. The session starts after the code.
- Secrets are encrypted with `NITRO_TWO_FACTOR_ENCRYPTION_KEY`. **Losing or changing the key locks out
  everyone who uses two-step sign-in** until an admin resets them. Without the key, nobody can turn it on
  and enrolled accounts are refused rather than let in with a password alone.

## 6o-2. Protection around signing in

| Part | Where |
|---|---|
| Pause after wrong passwords | `services/identity/src/utils/signInPause.ts`; counted per hashed email for all schools |
| Compulsory two-step sign-in | `tenants.two_factor_policy`; identity answers `two_factor_setup_required`, `server/middleware/01.session.ts` refuses other requests and `app/middleware/twoFactor.global.ts` opens Security |
| Human check (Turnstile) | `server/utils/humanCheck.ts`, `<FormHumanCheck>`; off without keys |
| Content security policy | `server/utils/contentSecurity.ts` and `server/plugins/01.contentSecurity.ts`; only reported in development |
| Mail server addresses | `services/notification/src/utils/smtpHost.ts` |

## 6o-3. Talking to families

| Part | Where |
|---|---|
| Announcements | `queries/communication/`, `utils/announcements.ts` (academic-service), `pages/announcements.vue` |
| Absence requests | `utils/absences.ts`, `components/family/absences.vue`, `pages/attendance/absences.vue` |
| Absence alerts | `saveClassRegister()` answers `absentIds`; `register.put.ts` in the portal sends the emails and never passes addresses on |
| Fee reminders | `utils/reminders.ts`, `server/api/fees/reminders.post.ts` |
| Invoices by email | `utils/invoiceMail.ts` (academic-service) finds the guardians, `server/utils/invoiceMail.ts` hands them to the mail queue, `server/api/fees/invoices/email/` previews and sends. The email and its PDF are made in notification-service (section 7) |
| Receipts by email | The same way: `utils/receiptMail.ts` in both places, `server/api/fees/payments/email/` (`finance.collect`). Reversed payments are never sent. Both share `server/utils/documentMail.ts` and `components/fees/emailForm.vue`. Needs internet, like all sending of emails: a payment that is still only on the device has no final receipt |
| Who gets mail about fees | `whoPays()` in `utils/reminders.ts`: fee payers, else the primary contact, else any guardian with an address |
| Sending | `sendNotices()` in `server/utils/notices.ts` hands them to the mail queue (section 7) |
| Emailing an announcement | `utils/announcementEmails.ts` and `worker.ts` (academic-service) |

Emailing an announcement answers at once and starts the `AnnouncementEmails` workflow. Each step queues the next 100
guardians and is tried again after a fault; `dedupe_key` makes sure nobody gets it twice. An announcement is marked
as emailed before the first step. The page shows how many were sent, are waiting or failed (`mail/batches`).

Marks are imported in the browser (`app/utils/markSheet.ts`) and saved like typed ones.

## 6p. Compiled Zod schemas

`packages/contracts/src/index.ts` starts with `import "zod/compile"`, so Zod turns each schema into fast code
the first time it is used. Checking a list of 5,000 learners became several times faster in Node.

| Where | What happens |
|---|---|
| Browser, `pnpm dev` | Every schema is compiled on first use |
| Workers | Compiling while handling a request is not allowed: Zod notices and uses its ordinary parser |
| Workers, schema wrapped in `compiled()` | Compiled while the Worker starts, so it is fast there too |

Use `compiled()` (`schemas/common.ts`) only for schemas that check long lists: each one adds to the start of
every Worker. A future content security policy without `unsafe-eval` also just means the ordinary parser.

## 6q. PDF files

`<AppPdfActions sheets=".report-card" name="…">` puts **Print** and **Download PDF** on a page. `sheets` is a selector;
every element it finds starts on a new page. The code is in `apps/portal/app/lib/pdf/` and loads on the first click:

| File | What it does |
|---|---|
| `stage.ts` | Lays a copy out in a hidden page with the paper's width and the `print:` styles, so phones and dark mode give the same file |
| `collect.ts` | Reads boxes, lines, words and pictures from that copy |
| `pages.ts` | Chooses page breaks that never cut a row, a line of text or a picture |
| `font.ts` | Prepares the Inter fonts for the file, including letters such as ɛ, ɔ and ₵ |
| `index.ts` | Writes the file with jsPDF. Text stays text: it can be selected and searched |

A new document needs no PDF code: design it in HTML, use `print:hidden` and `break-inside-avoid` as usual, and add the
buttons. Gradients, shadows and rotated elements are not drawn.

## 6r. Working offline

Why: [ADR-0014](../adr/0014-offline-first.md). All daily work uses it. What needs internet, and why, is in the [feature roadmap](../plans/roadmap/feature-roadmap.md), section 3.1.

| Part | Where |
|---|---|
| What pages use | `composables/useOffline.ts`: save, what waits, PIN, clear this device |
| Storage | `lib/device/store.ts` (the interface), `indexedDbStore.ts` (Dexie), `memoryStore.ts` (tests), `openStore.ts` (which one is used) |
| Encryption and PIN | `lib/device/vault.ts`; the key for signed-in people comes from `server/api/account/device-key.get.ts` |
| Queue of changes | `lib/device/queue.ts`: order, sending once, refusals, conflicts, one tab at a time (`locks.ts`) |
| Combining two people's work | `lib/device/sheetChange.ts`: any list with one entry per learner; `registerChange.ts` and `marksChange.ts` say what an entry is and how it is sent |
| Answers kept for later | `lib/device/answers.ts`, filled and used by `plugins/device.client.ts`, which wraps `fetch` |
| Marks of this term | `GET /api/assessment/offline`: only subjects the person teaches; `sheetFromPack()` and `assessmentsFromPack()` answer like the server |
| A new assessment | `lib/device/assessmentChange.ts`: its ID is made on the device, so it can be marked at once. `needs` in the queue holds its marks back until the server has it; `newSheetFromPack()` makes its mark sheet |
| Learners | `lib/device/learnerChange.ts`: a new learner (`admission`) and edited details (`learner`), joined field by field. `GET /api/learners/offline` fills the pack; `learnerListFromPack()` and `rosterFromPack()` answer like the server |
| Guardians | `lib/device/guardianChange.ts`, joined field by field with `fieldMerge.ts`, like learners. The server compares `base` with what it has (`GUARDIAN_CHANGED`) |
| Everything sent as it was made | `lib/device/requestChange.ts`: class, status, photo, adding or removing a guardian, invoice, announcement, publishing results. Pages use `useSaveRequest()` |
| Payments | `lib/device/paymentChange.ts`; `GET /api/fees/offline` holds what each learner owes and when that was true |
| Receipt numbers | `lib/device/receipts.ts` on the device, `utils/receiptNumbers.ts` in the service, table `billing.reserved_receipts` |
| Lists and timetable | `loadLists()` in `useOffline.ts` asks for them every two hours; `answers.ts` keeps what was answered |
| Registers of the coming days | `GET /api/attendance/offline`; `registerFromPack()` and `dayFromPack()` in contracts answer like the server |
| Opening the app | `public/sw.js`, `modules/offlineFiles.ts` (which files), `/offline-app` in `routeRules`, `middleware/offline.global.ts` |
| Screens | `pages/auth/offline.vue` (PIN), `pages/settings/offline.vue`, `components/offline/` |
| Devices | `identity.devices` and `identity.refused_changes`; `services/identity/src/queries/identity/devices.ts`, `pages/people/devices.vue` |
| Once on the server | `claimChange()` and `isRepeated()` in `services/academic/src/utils/changes.ts`, table `academic.applied_changes` |

**One change, from tap to server.** The page calls `saveRegister()` or `saveMarks()`. The change is encrypted and stored, then sent with its own ID.
The server records the ID and the marks in one transaction. When the answer is lost, the same ID is sent again and the server
answers without saving twice, without a second email and without a second line in the audit log.

**Learners.** A pack holds the current learners somebody may see: all with `learners.manage`, otherwise those of the classes they
teach. It comes in parts of 100. It has health notes only when the person has `learners.manage` and an administrator approved this device
(`mayKeepHealth()`); otherwise they are left out, also from pages that are kept. Changing them needs internet. Edits carry the version they started from (`LEARNER_CHANGED`); different
fields are put together, the same field is shown to a person (`learnerConflict.vue`). Changes for a learner the school does not have
yet wait for their admission (`needs`).

**Payments.** Each one is a change of its own and is never joined with another. `request_id` makes sure it is recorded once. Money is
divided over invoices only on the server, so an offline receipt shows no invoices and no balance.

**Publishing results.** The marks of that class that wait on the device go first: their targets are in `needs`. When one of them is
refused, publishing waits until the person settles it.

**Devices.** A browser has a random ID (`deviceId()`). It is registered when somebody signs in. When an administrator clears it, the
session ends, and the device removes that person's data the next time it asks: at sign-in, or from `POST /api/auth/device-check` for
people who are signed out. A device that never connects again cannot be reached; its data stays encrypted, and the PIN stops
working after 7 days. Refused changes are reported without their content, so administrators see that somebody's work is stuck.

**Trying it.** `pnpm test:offline` builds the portal into `.data/offline-test` when something changed, starts stand-ins for the services
(`apps/portal/test/offline/services.mjs`) and drives a browser. A new journey is one entry in `journeys` in `run.mjs`.

**Receipt numbers.** Somebody with `finance.collect` turns them on per device in Settings › Offline. The device then holds 30 numbers,
topped up while connected, and they belong to that person. A number used once is remembered outside the encrypted data, so
signing out or removing the data never hands it out twice. Numbers given back are never issued again, but are accepted when a
late payment used them. The number
on a receipt stays valid when the format changes. Only when the server does not know it for this person, or another payment
already has it, does the payment get a new number, and the person is told. Settings › Numbering lists numbers without a payment, which explains the gaps.

**Another storage.** Write a file next to `indexedDbStore.ts` that passes `test/device/storeContract.ts`, and return it from
`openStore.ts`. Nothing else changes. Data already on devices is not moved, so let the queue empty first.

**Another module.** Use `useSaveRequest()` with a new action in `REQUEST_ACTIONS` when nothing has to be joined. Otherwise add its kind to `changeKindEnum` (`packages/database/src/schema/academic/appliedChanges.ts`) and call `claimChange()` in its route; write its
`ChangeKind` beside `registerChange.ts` (with `createSheetKind()` when it has one entry per learner) and register it in `useOffline.ts`; then follow rule 9 of "Offline first" in `AGENTS.md`.

**The menu.** Without internet `offlineMenu()` (`utils/offlineMenu.ts`) puts the pages that open first and greys out the rest below. It asks `opensOffline()`,
so a new offline page moves up by itself.

**What counts as offline.** The browser says so, the portal does not answer, or it answers 502 or higher because its services or
database cannot be reached. The last one also happens with `pnpm dev`, where the portal runs on your computer and the database does not.

**While developing** the service worker keeps only the empty page (`prepare-development`); the code still comes from the development
server, so `pnpm dev` has to keep running. A build keeps the code too.

## 6s. Modules and birthdays

**Modules.** Admissions, attendance, timetable, assessment, fees and announcements can be switched off per school
(`tenant.institutions.disabled_modules`) and not allowed per customer in the owner console (`tenant.tenants.blocked_modules`).
Nothing is deleted.

| Part | Where |
|---|---|
| The list, and which addresses belong to a module | `packages/contracts/src/schemas/tenant/modules.ts`: `moduleOfApi()`, `moduleOfPage()` |
| What a new school starts without | `modulesOffAtStart()`, used when the tenant service creates a school |
| The server's check | `apps/portal/server/utils/modules.ts`, called in `middleware/01.session.ts` and by `requireInstitution()` |
| Menu, page and cards | `useModules().uses("fees")`; the dashboard layout shows `<AppModuleOff>` instead of a page that is off |
| Choosing them | `pages/settings/modules.vue`; `components/platform/schoolDetails.vue` in the owner console |

The check takes schools without the module out of the request's schools, so row-level security hides their records everywhere,
also a single invoice. A route needs nothing extra when its address is in `API_MODULES`. A page that mixes modules, such as
the dashboard, asks `hasModule(institution, key)` itself. Other running copies of the portal notice a change within a minute.

**A new module:** add it to `moduleKeySchema`, `moduleEnum`, both address lists, `moduleIcon` and `modules.items` in `en.json`. When existing
schools should not get it by themselves, its migration adds it to their `disabled_modules`.

**Birthdays.** `birthdayKeys()` and `birthdayIn()` (`schemas/portal/birthdays.ts`) decide the day; 29 February is the 28th in other years.
Learners use `student.learners.date_of_birth`, staff `identity.memberships.date_of_birth`. Colleagues get the day and never the year.
The dashboard has the next 14 days; `GET /api/birthdays` has a whole month.

## 6t. Dashboard order, roles per school, and approvals

**Dashboard.** Each card is a slot of `<DashboardBoard>` named in `DASHBOARD_CARDS` (`schemas/portal/dashboardLayout.ts`). A new card is added
there, as a slot and to `available` in `pages/dashboard.vue`, and as `dashboardLayout.cards.*` in `en.json`. The number there
is its normal width in a grid of 12. Order, hidden cards and changed widths are kept per person in
`identity.memberships.dashboard_layout`; `completeDashboardLayout()` makes an older one fit and puts a new card after the one it normally
follows. A card that renders nothing leaves no gap. Changes show at once and are saved one request at a time; a failed one puts the last
saved order back.

**Roles per school.** A built-in role counts in all the schools of a person. Each extra role counts in all of them, or in those on its
assignment (`identity.role_assignments.institution_ids`).

| Part | Where |
|---|---|
| What somebody may do where | `permissionsAt()` and `permissionsBySchool()` in `services/identity/src/utils/access.ts` |
| In a request | `requirePermission()` leaves only the schools where the permission is held (`limitToPermission()`), so row-level security hides the rest. After `requireInstitution()`, `session.user.permissions` are those of that school |
| In the app | `can()` answers for the chosen school. `GET /api/institutions` sends `my_permissions` to people whose permissions differ |
| In identity | `requireSessionUser()` only counts the schools the portal left |

So a route checks the permission first, then the school, and reads other permissions only after that.

**Requests and approvals.** In identity-service, which has the positions, roles and people, in the schema `workflow`
([ADR-0015](../adr/0015-fewer-services.md)).

| Part | Where |
|---|---|
| Rules | `packages/contracts/src/schemas/workflow/requests.ts`: `managersOf()`, `stepsFor()`, `mayDecide()` |
| Engine | `services/identity/src/utils/requests.ts`: `approversOf()`, `sendRequest()`, `decideRequest()` |
| Screens | `pages/requests.vue`, `pages/settings/requests.vue`, `components/requests/` |
| Emails | `apps/portal/server/utils/requests.ts` |

The people of each step are written down when a request is sent, so later changes to the steps do not touch it. A request nobody could
decide is refused when it is sent. Nobody decides their own request. The request's ID is made on the device, so sending twice counts once;
deciding needs internet, because somebody else may have decided already.

## 7. Notification service

`services/notification/src/`:

- `routes/internal/v1/mail/send.post.ts`: send a template for a tenant.
- `routes/internal/v1/mail/settings.{get,put}.ts`, `settings/test.post.ts`: tenant SMTP.
- `utils/mailConfig.ts`: tenant SMTP if active, otherwise the platform default, and the sender for the email's
  purpose. `mailPurposeOf` in `contracts/schemas/notification/mail.ts` gives every template its purpose.
- `routes/internal/v1/mail/settings/senders.put.ts`: a tenant's own sender per purpose.
- `utils/keyring.ts`: encryption keys and the tenant-bound AAD.
- `utils/mailer.ts`: `worker-mailer` over Workers sockets. `pnpm dev` runs in Node, where `src/dev/sockets.ts` stands in
  for them. In development a made-up server or address (`whyNotSentInDev()`) is printed instead, and the email counts as
  failed with that reason, never as sent.
- `utils/templates.ts`: HTML and text for every `MailTemplate`.
- `utils/emailLayout.ts`: the page every email uses.
- `utils/invoiceEmail.ts` and `utils/pdf/`: the invoice email and its attached PDF.
- `utils/emailColors.ts`: the school's primary colour as hex for buttons and links. A new colour in
  `themePrimaryColorSchema` needs an entry here.

**When mail is sent.** Almost all mail goes through a queue:

1. A service posts to `mail/queue`. The emails are saved in `notification.mail_messages`, their words and links
   encrypted, and only their ids go to the Cloudflare Queue.
2. The queue calls `mail/deliver` with up to 10 ids of one school (2 for invoices). They are claimed, so two deliveries never send the
   same one, and sent over one connection.
3. A refused email is tried again after 1, 5 and 20 minutes, 1 hour and 3 hours, then it has failed
   (`utils/deliveryRules.ts`). Emails with a short-lived link stop after 1 hour.
4. A schedule calls `mail/sweep` every 3 hours for emails the queue lost, and deletes those older than 30 days.

`worker.ts` is what Cloudflare runs: the built service plus the queue and the schedule, which only call these routes.
`pnpm dev` has no queue, so the service delivers in its own process. When an email is due is decided with the
database's `now()`, never with the server's clock: the two can differ by seconds, and a new email would then be left waiting.
`mail/latest` tells other screens how an email is doing, as the Invitations page shows. A new
invitation email drops an earlier one that still waits (`dropReplacedMail()`), because only the newest link works. Administrators see every email, and can send a
failed one again, under Settings › Email.

**Whose name an email carries.** Emails about a school name that school: `sendNotices()` and `mailApplicant()` take it, and
`joinedNames()` in `services/identity/src/utils/schools.ts` decides it for invitations. The organisation's name stands for all of
its schools, for tenant administrators and for more than three schools.

**The PDF of an invoice** is drawn while the email is sent, from the invoice saved in the queue. Workers get little
processor time, so `utils/pdf/writer.ts` writes the file itself and copies fonts that were prepared beforehand
(`scripts/build-pdf-fonts.mjs` → `src/assets/pdfFonts.json`), and a job holds only 2 invoices (`mailJobIds()`). The
browser sends the logo along as a small JPEG (`app/utils/mailLogo.ts`), because the server cannot read every image
format; without it the invoice goes out with the school's name only.

Sent directly, because somebody waits for the answer or because it belongs to no school: test emails, a new school's
invitation and the owner console's own mail. See [ADR 0004](../adr/0004-queues-workflows-durable-objects.md).

## 8. Environment variables

| Where | Variable | Notes |
|---|---|---|
| all services | `NITRO_INTERNAL_SERVICE_TOKEN` | 32+ chars; same value everywhere |
| portal | `NUXT_INTERNAL_SERVICE_TOKEN` | equals the services' token |
| portal | `NUXT_APP_SECRET` | 32+ chars; nuxt-auth-utils derives the cookie sealing key from it |
| portal | `NUXT_*_SERVICE_URL` (tenant, identity, notification, academic) | dev only; production uses service bindings |
| portal | `NUXT_CONSOLE_URL` | address of the owner console |
| portal | `NUXT_CLOUDFLARE_ACCESS_TEAM`, `NUXT_CLOUDFLARE_ACCESS_AUDIENCE` | Cloudflare Access in front of the owner console |
| portal | `NUXT_PUBLIC_TURNSTILE_SITE_KEY`, `NUXT_TURNSTILE_SECRET_KEY` | Turnstile; used only when both are set |
| tenant, identity, notification, academic | `NITRO_DATABASE_URL` | dev; production uses `HYPERDRIVE` |
| identity | `NITRO_NOTIFICATION_SERVICE_URL` | dev; production uses the `NOTIFICATION` binding |
| identity | `NITRO_SCHOOL_HOST_SUFFIX` | how a new school's address is built from its short name |
| identity | `NITRO_TWO_FACTOR_ENCRYPTION_KEY` | 32+ chars; encrypts two-step sign-in secrets. Never change it |
| notification | `NITRO_MAIL_ENCRYPTION_KEY`, `…_KEY_VERSION`, `…_PREVIOUS_KEYS` | SMTP password keyring |
| notification | `NITRO_DEFAULT_MAIL_FROM_ACCOUNT`, `…_INVITATION`, `…_ADMISSIONS`, `NITRO_DEFAULT_MAIL_REPLY_TO` | optional sender per kind of email |
| notification | `NITRO_DEFAULT_SMTP_*`, `NITRO_DEFAULT_MAIL_FROM_*` | platform fallback SMTP (port 465 or 587) |
| translation | `NITRO_DEEPL_API_KEY` (optional `NITRO_DEEPL_API_URL`) | DeepL API |
| CLI only | `DATABASE_URL`, `ATHENA_ALLOW_SEED`, `ATHENA_SEED_ADMIN_PASSWORD` | Drizzle Kit, seed, doctor |

Every `.env.example` lists its service's variables.

## 9. Where to make common changes

| Task | Steps |
|---|---|
| New table | schema file in `packages/database/src/schema/<schema>/` → export from that folder's `index.ts` → relations in `relations.ts` → `tenantIsolationPolicy` if tenant-scoped, and `schoolScopePolicy` or `learnerScopePolicy` if it belongs to a school → `pnpm db:generate` → add FORCE RLS to the migration → `pnpm db:migrate` |
| New internal endpoint | contracts schema (public + `WithTenant` variant) → query module → `routes/internal/v1/...` with `readValidatedBody` and `withTenant` → `defineRouteMeta` |
| New portal API | `apps/portal/server/api/...` → validate with contracts → `enforceRateLimit` for auth-like actions → `callService` → audit action and label if it changes data |
| New page | `app/pages/...` with `definePageMeta` → components in `app/components/<domain>/` → English strings in `en.json` → `pnpm i18n:sync` |
| New mail template | add to `mailTemplateSchema` → case in `notification/src/utils/templates.ts` |
| New error message | return a stable `statusText` code → add `apiErrors.<CODE>` to `en.json` |

## 10. Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | all apps and services |
| `pnpm lint` / `pnpm lint:fix` | ESLint (antfu) across the repo |
| `pnpm typecheck` / `pnpm test` / `pnpm build` | Turbo pipelines |
| `pnpm samples` | remake the test schools from `apps/portal/test/sampleSchools/data.ts` |
| `pnpm db:generate` / `db:migrate` / `db:doctor` / `db:seed` / `db:studio` | database |
| `pnpm i18n:sync` / `i18n:check` | generate and check fr/es (needs the translation service) |
| `pnpm apis` | list service APIs |
