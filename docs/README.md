# Athena School Management Platform — Documentation

> **Status:** Core modules built, staging live, production not set up ([status](plans/delivery/phase-2-status.md)) · **Owner:** Architecture Guild · **Last reviewed:** 2026-12-29
>
> This directory is the **single source of truth** for Athena. Code follows these documents; when code
> and docs disagree, the disagreement is a defect resolved by an ADR or a documentation change in the
> same pull request.

Athena is a multi-tenant, API-first, event-driven school management platform for every education
level — creche/nursery, primary, secondary, TVET, college and university — delivered as
independently deployable **Cloudflare Workers** in one pnpm/Turborepo monorepo.

> **Architecture baseline:** Cloudflare edge compute and data services, PostgreSQL via Hyperdrive,
> Nuxt 4.7 frontends with Nuxt 5 behaviour, Nitro service Workers, Drizzle ORM, strict TypeScript.
> The supplied single-app implementation plan has been reviewed, corrected and folded into
> [Cloudflare platform review](architecture/system/cloudflare-platform-review.md).

---

## 1. How to use this documentation

> **New here?** Use the **[navigation map](NAVIGATION.md)** — it gives reading paths by role, SDLC
> phase and question. For the one-page big picture, see the **[full context diagram](architecture/system/full-context.md)**.
> To find where something lives in the code, use the **[code navigation guide](guides/code-guide.md)**.

| If you are…                | Start here                                                                         | Then read                                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Executive / sponsor        | [Vision & scope](plans/product/vision-and-scope.md)                                   | [Roadmap, risks & cost](plans/roadmap/roadmap-risks-cost.md)                                                                         |
| Product / business analyst | [Vision & scope](plans/product/vision-and-scope.md)                                   | [Feature roadmap](plans/roadmap/feature-roadmap.md), [Requirements](plans/product/requirements.md), [Glossary](plans/product/glossary.md)                                                    |
| New engineer               | [System architecture](architecture/system/system-architecture.md)                      | [Monorepo & tooling](architecture/system/monorepo-and-tooling.md), [Database conventions](architecture/data/database-conventions.md)            |
| Service owner              | [Service catalog](architecture/system/service-catalog.md)                              | [Domain model](architecture/domain/domain-model.md), your bounded context                                                                   |
| Security / compliance      | [Security architecture](architecture/security/security-architecture.md)                      | [Identity & access](architecture/security/identity-and-access.md), [Threat model & privacy](architecture/security/threat-model-privacy-compliance.md) |
| Platform / SRE             | [Cloudflare CI/CD & infrastructure](operations/cicd-environments-infrastructure.md) | [Observability, SRE & DR](operations/observability-sre-dr.md)                                                                      |
| QA                         | [Test strategy](testing/test-strategy.md)                                       | [Requirements](plans/product/requirements.md), [API contracts](architecture/api/api-and-event-contracts.md)                                    |
| Integrator                 | [API & event contracts](architecture/api/api-and-event-contracts.md)                         | [Extensibility](architecture/system/extensibility.md)                                                                                 |

### Document map

```
docs/
├── README.md                     ← you are here
├── NAVIGATION.md                 map by role, phase and question
├── plans/                        WHAT we intend to build, and how far we are
│   ├── product/                  vision and scope, requirements, glossary
│   ├── delivery/                 SDLC plan, action checklist (every action + status), phase 2 status
│   └── roadmap/                  feature roadmap (what is built next), waves, risks, cost, KPIs
├── architecture/                 HOW the system is designed
│   ├── system/                   context, services, tenancy, events, frontend, tooling, extensibility
│   ├── domain/                   domain model, academics, finance, operations
│   ├── data/                     stores, conventions, Drizzle and migrations, schema reference
│   ├── security/                 security architecture, identity and access, threat model and privacy
│   └── api/                      API and event contracts, service API explorer
├── adr/                          WHY: decision records 0001–0015
├── guides/                       step-by-step instructions for people doing the work
│   ├── code-guide.md             where things live in the code
│   └── hosting-services.md       run locally, deploy, update, troubleshoot
├── testing/                      how we check it
│   ├── test-strategy.md          levels of tests, gates
│   ├── end-to-end-testing.md     manual run through every feature
│   ├── school-types.md           nine ready-made schools, one of each type
│   └── test-data/                their Excel files and expected results
└── operations/                   running it in production
    ├── cicd-environments-infrastructure.md
    └── observability-sre-dr.md
```

**One kind of content per folder.** Plans say what will be built and never contain instructions;
guides and testing never contain plans or status. Only `plans/delivery/` records what is done.

---

## 2. Document governance

| Rule                              | Detail                                                                                                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **One owner**                     | Every document has an owner in its header. Owners review on the cadence below.                                                   |
| **Versioned with code**           | Docs live in the monorepo and change through pull requests.                                                                      |
| **Decision records**              | Irreversible or cross-cutting decisions require an ADR (`docs/adr`). ADRs are immutable once accepted; supersede with a new ADR. |
| **Traceability**                  | Requirements use `FR-<DOMAIN>-###` / `NFR-<AREA>-###`. Tests, tickets and code reference those IDs.                              |
| **Definition of done**            | Every feature updates affected docs, threat model, runbooks and API contracts.                                                   |
| **Review cadence**                | Product & requirements quarterly; architecture and security semi-annually; runbooks after every incident.                        |
| **No secrets or production data** | Examples use synthetic identifiers. Never commit credentials, customer PII or production dumps.                                  |
| **Diagram-as-code**               | Mermaid only, embedded in the document that explains it. No binary diagram files.                                                |

### Status legend

`Draft` → `In review` → `Accepted` → `Superseded` / `Retired`. A document with no status line is
`Accepted` as part of this baseline.

---

## 3. Architecture in one page

```mermaid
flowchart LR
  subgraph Clients
    W[Web / PWA<br/>Nuxt 4]
    M[Mobile]
    K[Kiosks & devices]
    X[Partners]
  end

  subgraph Edge["Cloudflare edge"]
    DNS[DNS + TLS + CDN]
    WAF[WAF · DDoS · Bot Mgmt · Turnstile]
    GW[API gateway Worker<br/>JWT · rate limit · routing]
    APPS[Apps & BFF Workers<br/>portal · admin · parent · student]
    SVC[Domain Workers<br/>academic · student · finance · ...]
    DO[Durable Objects<br/>limits · sessions · sequences · realtime]
    Q[Queues<br/>events · notifications · audit]
    WF[Workflows<br/>onboarding · billing runs · report cards]
    KV[KV<br/>cache · config]
    R2[R2<br/>documents · media · backups · audit archive]
    AE[Analytics Engine<br/>metrics]
    AI[Workers AI · AI Gateway · Vectorize]
  end

  subgraph Data["Data plane (regional)"]
    HD[Hyperdrive<br/>pooling + cache]
    PG[(PostgreSQL<br/>per-service schemas)]
    RR[(Read replicas)]
  end

  subgraph External["Deliberate external services"]
    IDP[Enterprise SSO (optional)]
    PSP[Payment providers]
    MSG[Email / SMS]
  end

  W & M & K & X --> DNS --> WAF --> GW
  GW --> APPS
  APPS --> SVC
  APPS <--> DO
  SVC <--> DO
  SVC --> Q
  Q --> SVC
  SVC --> WF
  SVC --> KV
  SVC --> R2
  SVC --> HD --> PG
  HD --> RR
  SVC --> AE
  SVC --> AI
  APPS --> IDP
  SVC --> PSP
  Q --> MSG
```

**Non-negotiables**

1. **Tenant isolation in depth** — token claim → gateway → service → SQL predicate → Postgres RLS → R2 prefix/KMS context. Never rely on one layer.
2. **Every write is auditable** — who, what, when, from where, before/after, trace ID. Audit is queued and archived to R2 with object lock.
3. **Every call has timeout, retry and circuit-breaker semantics**; every Queue consumer is idempotent.
4. **No shared tables across services**; integration via service bindings, Queues/Workflows, never cross-service SQL joins.
5. **Everything is configuration** — calendars, levels, grading, fees, workflows and branding are data.
6. **Security, privacy and accessibility are release gates.**
7. **Build for failure** — a failed notification, reporting or AI dependency must never block enrolment, attendance or payment capture.
8. **Cloudflare is the platform, not the whole stack** — PostgreSQL, identity and money movement are deliberate, reviewed exceptions (see section 5).
9. **Offline first** — almost every operation works without internet and reaches the cloud later ([ADR-0014](adr/0014-offline-first.md)). Built for registers, assessments, marks and reading the timetable; the rest follows the [feature roadmap](plans/roadmap/feature-roadmap.md).

---

## 4. Target repository vs today

| Area | Today | Target |
| ---- | ----- | ------ |
| Frontend | `apps/portal`: one Nuxt app for staff, families, applicants and the owner console | The same app, installable and offline first |
| Backend | 8 Workers. `tenant`, `identity`, `academic`, `notification` and `translation` do the work; `gateway`, `authorization` and `audit` only answer health checks | Plus `operations`, `staff` and `finance` ([ADR-0015](adr/0015-fewer-services.md)) |
| Data | PostgreSQL in 13 schemas with forced row-level security, Hyperdrive on staging, private R2 files, KV for drafts | One schema per area, device storage that syncs |
| Auth | Self-hosted sign-in, reset, two-step sign-in, roles and permissions per school group | Roles per school, optional school SSO |
| Messaging | Email queue with retries, a workflow for announcements | SMS, WhatsApp, conversations, in-app list |
| Delivery | GitHub Actions: checks, and deploys to staging | Production, previews, monitoring |
| Tenancy | Shared database; schools are created from the owner console | Modules per school; dedicated cells for large customers |

What is done, action by action, is in the [checklist](plans/delivery/action-checklist.md).

---

## 5. Deliberate exceptions to "Cloudflare for everything"

Cloudflare is the compute, edge, storage and messaging platform. Two things should **not** be
forced onto it:

| Capability                     | Decision                                              | Why                                                                                                                                                                                                                                   |
| ------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Relational database**        | PostgreSQL (Neon/RDS/Cloud SQL) behind **Hyperdrive** | Cloudflare has no managed Postgres. D1 (SQLite) cannot safely carry multi-service financial ledgers, complex reporting and 1M-DAU write patterns. Hyperdrive is Cloudflare's supported bridge; the DB is the one regional dependency. |
| **Money movement & messaging** | Licensed PSPs and email/SMS providers                 | Cloudflare is not a payment processor or SMS aggregator. Adapters isolate vendors; no card data touches Athena.                                                                                                                       |

Everything else — CDN, WAF, DDoS, bot management, Turnstile, Workers, DO, KV, R2, Queues, Workflows,
Hyperdrive, Analytics Engine, Logpush, Images, Stream, AI Gateway, Vectorize, Waiting Room, API
Shield, Access, Tunnel, Load Balancing, DNS — is Cloudflare-native. See the responsibility map in
[Cloudflare platform review](architecture/system/cloudflare-platform-review.md).

---

## 6. Quick reference

| Item              | Standard                                                                                                       |
| ----------------- | -------------------------------------------------------------------------------------------------------------- |
| Edge runtime      | Cloudflare Workers (paid), compatibility date pinned per service                                               |
| Service framework | Nitro (Cloudflare module preset) + Zod + OpenAPI 3.1                                                           |
| Frontend          | Nuxt 4.7 with Nuxt 5 behaviour, Nitro v3, Vue 3, Nuxt UI, Tailwind, Pinia, Vue I18n                                                              |
| Database          | PostgreSQL 18 via Hyperdrive, Drizzle ORM, Drizzle Kit migrations                                              |
| Data services     | R2 (objects), KV (cache/config), Durable Objects (coordination), Queues (async), Workflows (durable)           |
| Analytics         | Analytics Engine + Logpush → R2/SIEM; Postgres read models                                                     |
| Identity          | Self-hosted credentials + `nuxt-auth-utils` sessions; Cloudflare Access for workforce; enterprise SSO optional |
| API               | REST/JSON + OpenAPI 3.1; service bindings internally; Queues for async                                         |
| Security          | WAF, API Shield, Turnstile, mTLS, Secrets Store, R2 object lock, OWASP ASVS L3                                 |
| IaC / deploy      | Wrangler (Workers) + Terraform (account resources) + GitHub Actions                                            |
| Identifiers       | UUIDv7, `snake_case` SQL, ISO-8601 UTC                                                                         |
| Money             | Whole minor units (`bigint`, pesewas) + ISO-4217|
| Repo              | pnpm workspaces + Turborepo, Changesets, Conventional Commits                                                  |
| Type safety       | `strict`, no `any`, no unsafe assertions; Zod at boundaries, inferred types                                    |

---

## 7. Open decisions

Product decisions are in the [feature roadmap, section 18](plans/roadmap/feature-roadmap.md#18-decisions-needed), and
those about the foundation in [Phase 2 status, section 4](plans/delivery/phase-2-status.md#4-decisions-blocking-the-next-increment).
Architecture questions that can wait:

| ID | Decision | Owner | Needed by |
| -- | -------- | ----- | --------- |
| OD-02 | Which school sign-in systems to support first (SAML/OIDC) | Security/Product | Stage 12 |
| OD-05 | Search: PostgreSQL or a separate search service | Architecture | When PostgreSQL is too slow |
| OD-06 | Format of a school's full data export | Architecture | First real school |
| OD-08 | Customer extensions: own Workers or webhooks only | Architecture | Stage 12 |

Decided: PostgreSQL on Neon (OD-01, region still open), Paystack for payments (OD-03), own payroll (OD-04), no D1 for core
data (OD-07, [ADR-0010](adr/0010-no-d1-for-core-data.md)).
