# Athena School Management Platform — Documentation

> **Status:** Planning baseline v1.3 · Foundation + self-hosted auth scaffolded · **Owner:** Architecture Guild · **Last reviewed:** 2026-11-11
>
> This directory is the **single source of truth** for Athena. Code follows these documents; when code
> and docs disagree, the disagreement is a defect resolved by an ADR or a documentation change in the
> same pull request.

Athena is a multi-tenant, API-first, event-driven school management platform for every education
level — creche/nursery, primary, secondary, TVET, college and university — delivered as
independently deployable **Cloudflare Workers** in one pnpm/Turborepo monorepo.

> **Architecture baseline:** Cloudflare edge compute and data services, PostgreSQL via Hyperdrive,
> Nuxt 4 frontends, Nitro service Workers, Drizzle ORM, strict TypeScript.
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
| Product / business analyst | [Vision & scope](plans/product/vision-and-scope.md)                                   | [Requirements](plans/product/requirements.md), [Glossary](plans/product/glossary.md)                                                    |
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
│   └── roadmap/                  delivery waves, risks, cost, KPIs
├── architecture/                 HOW the system is designed
│   ├── system/                   context, services, tenancy, events, frontend, tooling, extensibility
│   ├── domain/                   domain model, academics, finance, operations
│   ├── data/                     stores, conventions, Drizzle and migrations, schema reference
│   ├── security/                 security architecture, identity and access, threat model and privacy
│   └── api/                      API and event contracts, service API explorer
├── adr/                          WHY: decision records 0001–0013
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
8. **Cloudflare is the platform, not the whole stack** — PostgreSQL, identity and money movement are deliberate, reviewed exceptions (see §5).

---

## 4. Target repository vs today

| Area      | Today (Phase 2 scaffold)                                                 | Target                                                                |
| --------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Frontend  | `apps/portal` (Nuxt 4 + BFF), migrated prototype                         | `apps/portal`, `apps/admin`, `apps/student`, `apps/parent`, shared UI |
| Backend   | 5 skeleton Workers: gateway, tenant, identity, authorization, audit      | `services/*` — independently deployed Nitro Workers                   |
| Data      | No database wiring yet                                                   | PostgreSQL per service schema, Hyperdrive, R2, KV, DO                 |
| Auth      | Self-hosted login/logout/tenant resolution implemented; no MFA/reset yet | Self-hosted auth + optional enterprise SSO, Cedar/ReBAC authorization |
| Messaging | No Queues/Workflows/DO wiring yet                                        | Cloudflare Queues + Workflows + DO                                    |
| Delivery  | Turborepo + Wrangler dry-run + GitHub Actions CI and deploy workflow     | Terraform, environments, previews, GitOps promotion                   |
| Tenancy   | Service skeleton; no provisioning yet                                    | Shared-schema RLS by default; dedicated cells for enterprise          |

The Nuxt prototype now lives in `apps/portal`. The five service Workers expose health, security
headers and service metadata; tenant provisioning, identity/session flows, the authorization PDP and
the PostgreSQL/Hyperdrive + RLS foundation are the next increment.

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
| Money             | `numeric(19,4)` + ISO-4217; integer minor units at PSP boundaries                                              |
| Repo              | pnpm workspaces + Turborepo, Changesets, Conventional Commits                                                  |
| Type safety       | `strict`, no `any`, no unsafe assertions; Zod at boundaries, inferred types                                    |

---

## 7. Open decisions

| ID    | Decision                                                                        | Owner                     | Needed by |
| ----- | ------------------------------------------------------------------------------- | ------------------------- | --------- |
| OD-01 | Postgres provider (Neon vs RDS vs Cloud SQL) and region/cell topology           | CTO                       | Phase 1   |
| OD-02 | Enterprise SSO/SCIM federation priority (SAML/OIDC)                             | Security/Product          | Phase 4   |
| OD-03 | Payment providers per launch market (Stripe + local rails)                      | Product/Finance           | Phase 3   |
| OD-04 | Whether payroll is built in-house or via a payroll partner in the first release | Product                   | Phase 4   |
| OD-05 | Search: Postgres FTS + Vectorize/AI Search vs external OpenSearch               | Architecture              | Phase 4   |
| OD-06 | Tenant data export format (CSV bundle vs OneRoster/Ed-Fi)                       | Architecture/Integrations | Phase 5   |
| OD-07 | Whether to use D1 for any edge-local relational data (default: no)              | Architecture              | Phase 2   |
| OD-08 | Workers for Platforms for customer extensions vs webhooks only                  | Architecture              | Phase 6   |
