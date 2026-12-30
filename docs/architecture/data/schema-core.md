# Core Database Schema (DDL)

> **Status:** Accepted · **Owner:** Data Platform · **Version:** 1.0
>
> Reference DDL for the tenancy, identity, authorization, academic, admissions and student services.
> It is intentionally explicit: production migrations are generated from Drizzle schemas and
> reviewed against these invariants. `uuid` primary keys default to `uuidv7()` (PostgreSQL 18+).
>
> **Enums:** the authoritative Drizzle schema uses PostgreSQL enums for every status/role/type/state
> column. Where this reference DDL shows `text` + `CHECK` for readability, the implementation must use
> an enum per [AGENTS.md](../../../AGENTS.md).
>
> Conventions: see [Database conventions](database-conventions.md). All timestamps are UTC.

## 1. Schemas and extensions

```sql
create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists btree_gist;

create schema if not exists tenant;
create schema if not exists identity;
create schema if not exists authz;
create schema if not exists academic;
create schema if not exists admissions;
create schema if not exists student;
```

## 2. Tenancy

```sql
create table tenant.tenants (
  id                uuid primary key,
  slug              text not null unique,
  name              text not null,
  tenant_type       text not null
                    check (tenant_type in ('school','group','district','university','training_provider')),
  status            text not null default 'trial'
                    check (status in ('trial','active','past_due','suspended','offboarding','deleted')),
  plan_code         text not null,
  region            text not null,                 -- e.g. eu-west, us-east, af-south
  isolation_mode    text not null default 'shared'
                    check (isolation_mode in ('shared','schema','dedicated')),
  data_residency    text not null,
  default_locale    text not null default 'en',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1
);

create table tenant.institutions (
  id                    uuid primary key,
  tenant_id             uuid not null references tenant.tenants (id),
  parent_institution_id uuid references tenant.institutions (id),
  name                  text not null,
  code                  text not null,
  institution_type      text not null
                        check (institution_type in
                          ('early_years','primary','secondary','tvet','college','university','training')),
  timezone              text not null,               -- IANA, e.g. Africa/Accra
  currency              char(3) not null,            -- ISO 4217
  locale                text not null default 'en',
  address               jsonb not null default '{}'::jsonb,
  settings              jsonb not null default '{}'::jsonb,
  status                text not null default 'active'
                        check (status in ('active','inactive','closed')),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  version               integer not null default 1,
  unique (tenant_id, code)
);
create index ix_institutions_tenant_status on tenant.institutions (tenant_id, status);

create table tenant.campuses (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null references tenant.institutions (id),
  name            text not null,
  code            text not null,
  address         jsonb not null default '{}'::jsonb,
  timezone        text not null,
  status          text not null default 'active' check (status in ('active','inactive')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  version         integer not null default 1,
  unique (tenant_id, institution_id, code)
);
create index ix_campuses_tenant_institution on tenant.campuses (tenant_id, institution_id);

create table tenant.domains (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid references tenant.institutions (id),
  domain          citext not null unique,
  is_primary      boolean not null default false,
  verification_token text not null,
  verified_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index ix_domains_tenant on tenant.domains (tenant_id);

create table tenant.entitlements (
  id              uuid primary key,
  tenant_id       uuid not null,
  feature_code    text not null,
  enabled         boolean not null default true,
  limits          jsonb not null default '{}'::jsonb,
  effective_from  date not null default current_date,
  effective_to    date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, feature_code, effective_from)
);

create table tenant.provisioning_jobs (
  id              uuid primary key,
  tenant_id       uuid not null,
  workflow_id     text not null,
  status          text not null check (status in ('queued','running','succeeded','failed','compensated')),
  current_step    text,
  error           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
```

## 3. Identity

**Implemented model (2026-12-20): global users + per-tenant memberships.** A user is one global
account (email + password); access to a tenant comes from a membership. The Drizzle source of truth
is `packages/database/src/schema/identity/users.ts`.

```sql
create type identity.user_status as enum ('invited','active','suspended','deactivated');
create type identity.membership_status as enum ('invited','active','disabled');
-- identity.membership_role: tenant_admin, institution_admin, …, guardian, learner, auditor, integration

create table identity.users (                -- global: no tenant_id, no RLS
  id                uuid primary key default uuidv7(),
  email             text not null unique,    -- normalised to lower case by identity-service
  password_hash     text not null,           -- pbkdf2-sha256$<iterations>$<salt>$<hash>
  name              text not null,
  status            identity.user_status not null default 'active',
  email_verified_at timestamptz,
  last_login_at     timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table identity.memberships (          -- tenant-scoped, RLS: tenant or own user
  id         uuid primary key default uuidv7(),
  tenant_id  uuid not null,
  user_id    uuid not null references identity.users (id) on delete cascade,
  role       identity.membership_role not null default 'learner',
  status     identity.membership_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);
create index identity_memberships_user_idx on identity.memberships (user_id);
```

`identity.sessions` and `identity.auth_tokens` carry both `tenant_id` and `user_id` and use the same
RLS policy as memberships (see [multi-tenancy, section 3.3](../system/multi-tenancy.md)).

**Consequences of global accounts:**

- One password spans every tenant the user belongs to; a password change or reset in one school
  changes it everywhere and revokes the user's sessions in every tenant.
- Signup in another tenant with an existing verified email creates no new credentials (uniform
  response; see [Identity & access, section 2.1.1](../security/identity-and-access.md)).
- Email verification is per account, not per tenant.
- Tenants needing separate credentials (e.g. strict data-controller separation) need enterprise SSO
  or a dedicated cell.
- Lockout counters (`failed_attempts`, `locked_until`) are **not implemented**; brute force is
  limited by rate limits only.

The tables below (`profiles` onward) are the **target** model and are not yet implemented.

create table identity.profiles (
  user_id             uuid primary key references identity.users (id),
  tenant_id           uuid not null,
  first_name          text not null,
  middle_name         text,
  last_name           text not null,
  preferred_name      text,
  date_of_birth       date,
  gender              text,
  phone               text,
  locale              text not null default 'en',
  photo_document_id   uuid,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table identity.identity_links (
  id              uuid primary key,
  tenant_id       uuid not null,
  user_id         uuid not null references identity.users (id) on delete cascade,
  provider        text not null,           -- oidc issuer / saml entity
  subject         text not null,
  created_at      timestamptz not null default now(),
  unique (tenant_id, provider, subject)
);

create table identity.sessions (
  id                  uuid primary key,
  tenant_id           uuid not null,
  user_id             uuid not null references identity.users (id) on delete cascade,
  assurance           text not null default 'aal1' check (assurance in ('aal1','aal2','aal3')),
  ip                  inet,
  user_agent          text,
  created_at          timestamptz not null default now(),
  last_seen_at        timestamptz not null default now(),
  expires_at          timestamptz not null,
  revoked_at          timestamptz,
  revocation_reason   text,
  version             integer not null default 1
);
create index ix_sessions_user_active
  on identity.sessions (tenant_id, user_id, expires_at)
  where revoked_at is null;

create table identity.mfa_factors (
  id                  uuid primary key,
  tenant_id           uuid not null,
  user_id             uuid not null references identity.users (id) on delete cascade,
  factor_type         text not null check (factor_type in ('totp','webauthn','recovery_code')),
  label               text,
  secret_ciphertext   bytea,              -- never plaintext
  key_version         integer,
  credential_id       text,               -- WebAuthn
  public_key          bytea,              -- WebAuthn
  confirmed_at        timestamptz,
  last_used_at        timestamptz,
  created_at          timestamptz not null default now()
);
create unique index uq_mfa_webauthn
  on identity.mfa_factors (tenant_id, user_id, credential_id)
  where factor_type = 'webauthn';

create table identity.invitations (
  id              uuid primary key,
  tenant_id       uuid not null,
  email           citext not null,
  role_code       text not null,
  institution_id  uuid,
  token_hash      text not null unique,
  invited_by      uuid not null,
  expires_at      timestamptz not null,
  accepted_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index ix_invitations_tenant_email on identity.invitations (tenant_id, email);

create table identity.consents (
  id              uuid primary key,
  tenant_id       uuid not null,
  user_id         uuid not null,
  purpose         text not null,
  policy_version  text not null,
  granted_at      timestamptz,
  withdrawn_at    timestamptz,
  evidence        jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  unique (tenant_id, user_id, purpose, policy_version)
);
```

## 4. Authorization

```sql
-- Platform-level catalog; no tenant_id. Read-only to services.
create table authz.permissions (
  code          text primary key,           -- resource:action
  resource      text not null,
  action        text not null,
  description   text not null,
  is_sensitive  boolean not null default false
);

create table authz.roles (
  id          uuid primary key,
  tenant_id   uuid not null,
  code        text not null,
  name        text not null,
  is_system   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (tenant_id, code)
);

create table authz.role_permissions (
  tenant_id       uuid not null,
  role_id         uuid not null references authz.roles (id) on delete cascade,
  permission_code text not null references authz.permissions (code),
  primary key (tenant_id, role_id, permission_code)
);

create table authz.role_assignments (
  id              uuid primary key,
  tenant_id       uuid not null,
  user_id         uuid not null,
  role_id         uuid not null references authz.roles (id),
  scope_type      text not null check (scope_type in ('tenant','institution','campus','section','student')),
  scope_id        uuid,
  effective_from  date not null default current_date,
  effective_to    date,
  created_by      uuid not null,
  created_at      timestamptz not null default now(),
  constraint ck_scope_id check (
    (scope_type = 'tenant' and scope_id is null) or
    (scope_type <> 'tenant' and scope_id is not null)
  )
);
create unique index uq_role_assignment_active
  on authz.role_assignments (tenant_id, user_id, role_id, scope_type, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where effective_to is null;

create table authz.relation_tuples (
  id            uuid primary key,
  tenant_id     uuid not null,
  subject_type  text not null,     -- user, group, service
  subject_id    uuid not null,
  relation      text not null,     -- guardian_of, teacher_of, assigned_to, approver_of
  object_type   text not null,     -- student, section, invoice
  object_id     uuid not null,
  created_at    timestamptz not null default now(),
  created_by    uuid not null,
  unique (tenant_id, subject_type, subject_id, relation, object_type, object_id)
);
create index ix_relation_object on authz.relation_tuples (tenant_id, object_type, object_id, relation);
create index ix_relation_subject on authz.relation_tuples (tenant_id, subject_type, subject_id, relation);

create table authz.policies (
  id            uuid primary key,
  tenant_id     uuid not null,
  policy_key    text not null,
  version       integer not null,
  cedar_text    text not null,
  status        text not null check (status in ('draft','published','retired')),
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (tenant_id, policy_key, version)
);
```

## 5. Academic structure

```sql
create table academic.academic_years (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null,
  name            text not null,                 -- 2026/27
  starts_on       date not null,
  ends_on         date not null,
  status          text not null default 'planned'
                  check (status in ('planned','active','closed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  version         integer not null default 1,
  constraint ck_year_dates check (ends_on > starts_on),
  unique (tenant_id, institution_id, name)
);

create table academic.terms (
  id                uuid primary key,
  tenant_id         uuid not null,
  academic_year_id  uuid not null references academic.academic_years (id),
  name              text not null,
  sequence          integer not null,
  starts_on         date not null,
  ends_on           date not null,
  status            text not null default 'planned'
                    check (status in ('planned','active','closed')),
  allows_overlap    boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1,
  constraint ck_term_dates check (ends_on > starts_on),
  unique (tenant_id, academic_year_id, sequence)
);

create table academic.education_levels (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null,
  code            text not null,                  -- creche, kg, g1, y1, l4
  name            text not null,
  sequence        integer not null,
  age_min         integer,
  age_max         integer,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, institution_id, code),
  unique (tenant_id, institution_id, sequence)
);

create table academic.programmes (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null,
  code            text not null,
  name            text not null,
  level_id        uuid references academic.education_levels (id),
  award           text,
  status          text not null default 'active' check (status in ('draft','active','archived')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, institution_id, code)
);

create table academic.curricula (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null,
  code            text not null,
  name            text not null,
  framework       text not null check (framework in ('national','ib','cambridge','tvet_competency','custom')),
  status          text not null default 'draft' check (status in ('draft','active','archived')),
  created_at      timestamptz not null default now(),
  unique (tenant_id, institution_id, code)
);

create table academic.curriculum_versions (
  id              uuid primary key,
  tenant_id       uuid not null,
  curriculum_id   uuid not null references academic.curricula (id),
  version_no      integer not null,
  outcomes        jsonb not null default '[]'::jsonb,   -- validated outcome tree
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (tenant_id, curriculum_id, version_no)
);

create table academic.courses (
  id              uuid primary key,
  tenant_id       uuid not null,
  institution_id  uuid not null,
  code            text not null,
  title           text not null,
  credit_value    numeric(9,2) not null default 0,
  department      text,
  status          text not null default 'active' check (status in ('draft','active','archived')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (tenant_id, institution_id, code)
);

create table academic.course_versions (
  id              uuid primary key,
  tenant_id       uuid not null,
  course_id       uuid not null references academic.courses (id),
  version_no      integer not null,
  outcomes        jsonb not null default '[]'::jsonb,
  assessment_structure jsonb not null default '{}'::jsonb,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (tenant_id, course_id, version_no)
);

create table academic.programme_versions (
  id                    uuid primary key,
  tenant_id             uuid not null,
  programme_id          uuid not null references academic.programmes (id),
  version_no            integer not null,
  curriculum_version_id uuid references academic.curriculum_versions (id),
  duration_terms        integer not null default 1,
  credits_required      numeric(9,2) not null default 0,
  effective_from        date not null default current_date,
  published_at          timestamptz,
  created_at            timestamptz not null default now(),
  unique (tenant_id, programme_id, version_no)
);

create table academic.programme_courses (
  id                    uuid primary key,
  tenant_id             uuid not null,
  programme_version_id  uuid not null references academic.programme_versions (id) on delete cascade,
  course_id             uuid not null references academic.courses (id),
  term_sequence         integer not null,
  is_required           boolean not null default true,
  credits               numeric(9,2) not null default 0,
  unique (tenant_id, programme_version_id, course_id, term_sequence)
);

create table academic.rooms (
  id              uuid primary key,
  tenant_id       uuid not null,
  campus_id       uuid not null,
  code            text not null,
  name            text,
  capacity        integer not null check (capacity > 0),
  room_type       text not null default 'classroom',
  created_at      timestamptz not null default now(),
  unique (tenant_id, campus_id, code)
);

create table academic.sections (
  id                uuid primary key,
  tenant_id         uuid not null,
  institution_id    uuid not null,
  campus_id         uuid,                        -- tenant.campuses id, no cross-schema FK
  term_id           uuid not null references academic.terms (id),
  course_version_id uuid not null references academic.course_versions (id),
  code              text not null,
  capacity          integer not null check (capacity > 0),
  delivery_mode     text not null default 'in_person'
                    check (delivery_mode in ('in_person','online','hybrid','workplace')),
  language          text not null default 'en',
  status            text not null default 'planned' check (status in ('planned','open','closed','cancelled')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1,
  unique (tenant_id, term_id, code)
);
create index ix_sections_term on academic.sections (tenant_id, term_id, status);

create table academic.section_teachers (
  id              uuid primary key,
  tenant_id       uuid not null,
  section_id      uuid not null references academic.sections (id) on delete cascade,
  user_id         uuid not null,
  role            text not null default 'lead' check (role in ('lead','co_teacher','assistant')),
  created_at      timestamptz not null default now(),
  unique (tenant_id, section_id, user_id, role)
);
create index ix_section_teachers_user on academic.section_teachers (tenant_id, user_id);
```

## 6. Admissions

```sql
create table admissions.intakes (
  id                uuid primary key,
  tenant_id         uuid not null,
  institution_id    uuid not null,
  programme_id      uuid not null,                  -- academic.programmes id, no cross-schema FK
  academic_year_id  uuid not null,                  -- academic.academic_years id
  term_id           uuid not null,                  -- academic.terms id
  opens_at          timestamptz not null,
  closes_at         timestamptz not null,
  capacity          integer not null check (capacity >= 0),
  status            text not null default 'draft' check (status in ('draft','open','closed','archived')),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1,
  constraint ck_intake_window check (closes_at > opens_at)
);

create table admissions.application_forms (
  id              uuid primary key,
  tenant_id       uuid not null,
  intake_id       uuid not null references admissions.intakes (id),
  version_no      integer not null,
  schema          jsonb not null,                 -- JSON Schema + UI hints
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  unique (tenant_id, intake_id, version_no)
);

create table admissions.applicants (
  id              uuid primary key,
  tenant_id       uuid not null,
  first_name      text not null,
  last_name       text not null,
  email           citext,
  phone           text,
  date_of_birth   date,
  nationality     text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  version         integer not null default 1
);
create index ix_applicants_tenant_email on admissions.applicants (tenant_id, email);
create index ix_applicants_tenant_phone on admissions.applicants (tenant_id, phone);

create table admissions.applications (
  id                uuid primary key,
  tenant_id         uuid not null,
  intake_id         uuid not null references admissions.intakes (id),
  applicant_id      uuid not null references admissions.applicants (id),
  form_version_id   uuid not null references admissions.application_forms (id),
  status            text not null default 'draft'
                    check (status in ('draft','submitted','under_review','waitlisted','offered','accepted','declined','rejected','expired','converted')),
  submitted_at      timestamptz,
  score             numeric(9,2),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1,
  unique (tenant_id, intake_id, applicant_id)
);
create index ix_applications_intake_status on admissions.applications (tenant_id, intake_id, status);

create table admissions.application_answers (
  id              uuid primary key,
  tenant_id       uuid not null,
  application_id  uuid not null references admissions.applications (id) on delete cascade,
  field_key       text not null,
  value           jsonb,
  unique (tenant_id, application_id, field_key)
);

create table admissions.reviews (
  id              uuid primary key,
  tenant_id       uuid not null,
  application_id  uuid not null references admissions.applications (id) on delete cascade,
  reviewer_id     uuid not null,
  stage           text not null,
  score           numeric(9,2),
  comments        text,
  created_at      timestamptz not null default now()
);
create index ix_reviews_application on admissions.reviews (tenant_id, application_id, created_at);

create table admissions.decisions (
  id              uuid primary key,
  tenant_id       uuid not null,
  application_id  uuid not null unique references admissions.applications (id),
  decision        text not null check (decision in ('offer','waitlist','reject','hold')),
  reason          text,
  decided_by      uuid not null,
  decided_at      timestamptz not null default now()
);

create table admissions.offers (
  id              uuid primary key,
  tenant_id       uuid not null,
  application_id  uuid not null references admissions.applications (id),
  programme_id    uuid not null,
  term_id         uuid not null,
  conditions      text,
  expires_at      timestamptz not null,
  status          text not null default 'issued'
                  check (status in ('issued','accepted','declined','expired','withdrawn')),
  accepted_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  version         integer not null default 1
);
create unique index uq_offer_active
  on admissions.offers (tenant_id, application_id)
  where status in ('issued','accepted');

create table admissions.waitlist_entries (
  id              uuid primary key,
  tenant_id       uuid not null,
  intake_id       uuid not null references admissions.intakes (id),
  application_id  uuid not null references admissions.applications (id),
  position        integer not null,
  added_at        timestamptz not null default now(),
  unique (tenant_id, intake_id, application_id),
  unique (tenant_id, intake_id, position)
);
```

## 7. Student and enrolment

```sql
create table student.students (
  id                uuid primary key,
  tenant_id         uuid not null,
  institution_id    uuid not null,
  student_number    text not null,
  status            text not null default 'applicant'
                    check (status in ('applicant','offered','enrolled','active','suspended','withdrawn','graduated','alumni','deceased')),
  admission_date    date,
  exit_date         date,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  version           integer not null default 1,
  unique (tenant_id, institution_id, student_number)
);
create index ix_students_tenant_status on student.students (tenant_id, institution_id, status);

create table student.student_profiles (
  student_id            uuid primary key references student.students (id),
  tenant_id             uuid not null,
  legal_first_name      text not null,
  legal_last_name       text not null,
  preferred_name        text,
  date_of_birth         date,
  gender                text,
  nationality           text,
  national_id_ciphertext bytea,
  national_id_key_version integer,
  address               jsonb not null default '{}'::jsonb,
  photo_document_id     uuid,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table student.guardians (
  id              uuid primary key,
  tenant_id       uuid not null,
  user_id         uuid,                       -- linked identity, if any
  first_name      text not null,
  last_name       text not null,
  email           citext,
  phone           text,
  occupation      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  version         integer not null default 1
);
create index ix_guardians_tenant_email on student.guardians (tenant_id, email);

create table student.student_guardians (
  id                      uuid primary key,
  tenant_id               uuid not null,
  student_id              uuid not null references student.students (id) on delete cascade,
  guardian_id             uuid not null references student.guardians (id),
  relationship            text not null,
  is_primary              boolean not null default false,
  is_emergency_contact    boolean not null default false,
  can_pickup              boolean not null default false,
  can_receive_communications boolean not null default true,
  financial_responsibility boolean not null default false,
  custody_notes           text,
  verified_at             timestamptz,
  created_at              timestamptz not null default now(),
  unique (tenant_id, student_id, guardian_id)
);
create index ix_student_guardians_guardian on student.student_guardians (tenant_id, guardian_id);

create table student.pickup_authorisations (
  id              uuid primary key,
  tenant_id       uuid not null,
  student_id      uuid not null references student.students (id) on delete cascade,
  full_name       text not null,
  phone           text,
  relationship    text,
  valid_from      date not null default current_date,
  valid_to        date,
  verified_at     timestamptz,
  created_at      timestamptz not null default now(),
  constraint ck_pickup_dates check (valid_to is null or valid_to >= valid_from)
);

create table student.enrolments (
  id                    uuid primary key,
  tenant_id             uuid not null,
  student_id            uuid not null references student.students (id),
  programme_version_id  uuid not null,
  section_id            uuid not null,
  term_id               uuid not null,
  status                text not null default 'active'
                        check (status in ('pending','active','transferred','withdrawn','completed','cancelled')),
  effective_from        date not null,
  effective_to          date,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  version               integer not null default 1,
  constraint ck_enrolment_dates check (effective_to is null or effective_to > effective_from)
);
create unique index uq_enrolment_active
  on student.enrolments (tenant_id, student_id, section_id, term_id)
  where status = 'active';
create index ix_enrolments_section_active
  on student.enrolments (tenant_id, section_id)
  where status = 'active';

create table student.enrolment_status_history (
  id              uuid primary key,
  tenant_id       uuid not null,
  enrolment_id    uuid not null references student.enrolments (id) on delete cascade,
  from_status     text,
  to_status       text not null,
  reason          text,
  changed_by      uuid not null,
  changed_at      timestamptz not null default now()
);
create index ix_enrolment_history on student.enrolment_status_history (tenant_id, enrolment_id, changed_at);

create table student.support_plans (
  id              uuid primary key,
  tenant_id       uuid not null,
  student_id      uuid not null references student.students (id) on delete cascade,
  plan_type       text not null,             -- iep, send, medical, behaviour
  summary_ciphertext bytea,
  key_version     integer,
  accommodations  jsonb not null default '[]'::jsonb,
  review_on       date,
  status          text not null default 'active' check (status in ('draft','active','under_review','closed')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table student.consents (
  id              uuid primary key,
  tenant_id       uuid not null,
  student_id      uuid not null references student.students (id) on delete cascade,
  purpose         text not null,
  policy_version  text not null,
  granted_by      uuid not null,
  granted_at      timestamptz,
  withdrawn_at    timestamptz,
  evidence        jsonb not null default '{}'::jsonb,
  unique (tenant_id, student_id, purpose, policy_version)
);
```

## 8. Row-level security

Apply to every table with `tenant_id`; `tenant.tenants` is keyed by `id`.

```sql
do $$
declare r record;
begin
  for r in
    select schemaname, tablename
    from pg_tables
    where schemaname in ('tenant','identity','authz','academic','admissions','student')
      and tablename <> 'permissions'
  loop
    execute format('alter table %I.%I enable row level security', r.schemaname, r.tablename);
    execute format('alter table %I.%I force row level security', r.schemaname, r.tablename);

    if r.schemaname = 'tenant' and r.tablename = 'tenants' then
      execute format(
        'create policy tenant_self on %I.%I using (id = current_setting(''app.tenant_id'', true)::uuid) with check (id = current_setting(''app.tenant_id'', true)::uuid)',
        r.schemaname, r.tablename);
    else
      execute format(
        'create policy tenant_isolation on %I.%I using (tenant_id = current_setting(''app.tenant_id'', true)::uuid) with check (tenant_id = current_setting(''app.tenant_id'', true)::uuid)',
        r.schemaname, r.tablename);
    end if;
  end loop;
end $$;
```

Exceptions and controls:

- `authz.permissions` is platform-level, read-only, contains no tenant data.
- The control-plane role (`tenant_provisioner`) has `BYPASSRLS` and is used only by the provisioning
  Workflow; every use is audited.
- Missing `app.tenant_id` must cause an error. Add a guard in the connection helper; optionally use
  `current_setting('app.tenant_id')` without `true` in critical policies to fail hard.

## 9. Grants

```sql
-- Least privilege, per service. Repeat for each service role.
grant usage on schema student to student_app;
grant select, insert, update, delete on all tables in schema student to student_app;
grant usage, select on all sequences in schema student to student_app;
alter default privileges in schema student
  grant select, insert, update, delete on tables to student_app;

grant usage on schema student to student_ro;
grant select on all tables in schema student to student_ro;

-- Migrations only
grant usage, create on schema student to student_migrator;
```

## 10. Standard triggers

```sql
create or replace function platform_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Example; apply to tables with updated_at
create trigger trg_students_updated
  before update on student.students
  for each row execute function platform_set_updated_at();
```

## 11. Data integrity notes

| Invariant                                     | Enforcement                                         |
| --------------------------------------------- | --------------------------------------------------- |
| Tenant isolation                              | RLS + explicit predicate + cross-tenant tests       |
| One active enrolment per learner/section/term | Partial unique index                                |
| Unique student number per institution         | Unique constraint                                   |
| Guardian link verified before access          | `verified_at` + authorization policy                |
| Offer acceptance capacity                     | Transaction + seat reservation (DO/DB)              |
| No cross-tenant domain                        | Unique `domain` globally; tenant ownership verified |
| Sessions revocable                            | `revoked_at` + version; DO invalidation             |
| Immutable issued documents                    | Separate tables/snapshots in finance/assessment     |

This schema is the reference; per-service Drizzle definitions must match it, and migrations must be
reviewed against the invariants above.
