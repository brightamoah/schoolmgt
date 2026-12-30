# Documentation Navigation Map

> **Status:** Accepted · **Owner:** Architecture Guild · **Version:** 1.0
>
> Start at [docs/README.md](README.md) if you are new. This page is the **map**: it tells you which
> document to read, in which order, for your role, your phase and your question.

## 1. The whole picture first

- **[Full context diagram](architecture/system/full-context.md)** — actors, edge, services, data,
  external systems and controls in one view.
- **[System architecture](architecture/system/system-architecture.md)** — C4 views, runtime flows,
  failure modes and capacity.
- **[Service catalog](architecture/system/service-catalog.md)** — who owns what, and how services depend
  on each other.

## 2. Documentation map

```mermaid
flowchart TB
  ROOT["docs/README.md<br/>start here"]
  ROOT --> CTX["01 · Full context<br/>actors · edge · services · data"]
  ROOT --> PROD["00 · Product"]
  ROOT --> ARCH["01 · Architecture"]
  ROOT --> DOM["02 · Domain"]
  ROOT --> DATA["03 · Data"]
  ROOT --> SEC["04 · Security"]
  ROOT --> API["05 · API"]
  ROOT --> SDLC["06 · SDLC"]
  ROOT --> DEV["07 · DevOps"]
  ROOT --> TEST["08 · Quality"]
  ROOT --> ROAD["09 · Roadmap"]
  ROOT --> GUIDE["10 · Guides"]
  ROOT --> ADR["ADRs<br/>decisions"]

  PROD --> P1["Vision & scope"]
  PROD --> P2[Requirements]
  PROD --> P3[Glossary]

  ARCH --> A1[System architecture]
  ARCH --> A2[Service catalog]
  ARCH --> A3["Monorepo & tooling"]
  ARCH --> A4["Integration & events"]
  ARCH --> A5[Multi-tenancy]
  ARCH --> A6[Extensibility]
  ARCH --> A7[Frontend]
  ARCH --> A8[Cloudflare review]

  DOM --> D1[Domain model]
  DOM --> D2["Academics & assessment"]
  DOM --> D3[Finance]
  DOM --> D4["Operations & engagement"]

  DATA --> DA1[Data architecture]
  DATA --> DA2[DB conventions]
  DATA --> DA3[Schema: core]
  DATA --> DA4["Schema: finance & assessment"]
  DATA --> DA5[Schema: operations]
  DATA --> DA6["Drizzle & migrations"]

  SEC --> S1[Security architecture]
  SEC --> S2["Identity & access"]
  SEC --> S3[Threat model · privacy · compliance]

  API --> API1["API & event contracts"]
  API --> API2[Service API explorer]

  SDLC --> SD1[SDLC plan]
  SDLC --> SD2[Action checklist]
  SDLC --> SD3[Phase 2 status]

  DEV --> DV1[CI/CD · environments · infra]
  DEV --> DV2[Observability · SRE · DR]

  TEST --> T1[Test strategy]
  TEST --> T2[End-to-end testing]
  TEST --> T3["School types & test data"]

  ROAD --> R2[Feature roadmap]
  ROAD --> R1[Roadmap · risks · cost]

  GUIDE --> G1[Code guide]
  GUIDE --> G2[Hosting guide]

  ADR --> AD1[ADR index]
```

## 3. Choose your path

### By role

| Role                            | Read in this order                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Executive / sponsor**         | [Vision & scope](plans/product/vision-and-scope.md) → [Roadmap, risks & cost](plans/roadmap/roadmap-risks-cost.md) → [SDLC gates](plans/delivery/sdlc-plan.md#2-timeline) → [Threat model & compliance](architecture/security/threat-model-privacy-compliance.md#10-compliance-matrix)                                                                                                                                                                 |
| **Product / business analyst**  | [Vision & scope](plans/product/vision-and-scope.md) → [Requirements](plans/product/requirements.md) → [Glossary](plans/product/glossary.md) → [Domain model](architecture/domain/domain-model.md) → [Academics](architecture/domain/academics-and-assessment.md) → [Finance](architecture/domain/finance.md) → [Operations](architecture/domain/operations-and-engagement.md)                                                                                                    |
| **New engineer**                | [Full context](architecture/system/full-context.md) → [System architecture](architecture/system/system-architecture.md) → [Monorepo & tooling](architecture/system/monorepo-and-tooling.md) → [DB conventions](architecture/data/database-conventions.md) → [Service catalog](architecture/system/service-catalog.md) → [API & events](architecture/api/api-and-event-contracts.md) → [Test strategy](testing/test-strategy.md)                                  |
| **Backend service owner**       | [Service catalog](architecture/system/service-catalog.md) → [Domain model](architecture/domain/domain-model.md) → your schema ([core](architecture/data/schema-core.md), [finance](architecture/data/schema-finance-assessment.md), [operations](architecture/data/schema-operations.md)) → [Integration & events](architecture/system/integration-and-events.md) → [Multi-tenancy](architecture/system/multi-tenancy.md) → [Identity & access](architecture/security/identity-and-access.md) |
| **Frontend engineer**           | [Frontend architecture](architecture/system/frontend-architecture.md) → [API & events](architecture/api/api-and-event-contracts.md) → [Identity & access](architecture/security/identity-and-access.md) → [Test strategy](testing/test-strategy.md) → [Accessibility gates](testing/test-strategy.md#9-accessibility-testing)                                                                                                                     |
| **Security / AppSec**           | [Security architecture](architecture/security/security-architecture.md) → [Identity & access](architecture/security/identity-and-access.md) → [Threat model & compliance](architecture/security/threat-model-privacy-compliance.md) → [Multi-tenancy](architecture/system/multi-tenancy.md) → [API contracts](architecture/api/api-and-event-contracts.md) → [CI/CD controls](operations/cicd-environments-infrastructure.md)                                                |
| **SRE / platform**              | [CI/CD & infrastructure](operations/cicd-environments-infrastructure.md) → [Observability, SRE & DR](operations/observability-sre-dr.md) → [System architecture](architecture/system/system-architecture.md) → [Multi-tenancy](architecture/system/multi-tenancy.md) → [Test strategy](testing/test-strategy.md)                                                                                                                       |
| **Data / analytics**            | [Data architecture](architecture/data/data-architecture.md) → [DB conventions](architecture/data/database-conventions.md) → [Core schema](architecture/data/schema-core.md) → [Finance & assessment schema](architecture/data/schema-finance-assessment.md) → [Operations schema](architecture/data/schema-operations.md) → [Domain model](architecture/domain/domain-model.md)                                                                                                             |
| **Compliance / auditor**        | [Threat model, privacy & compliance](architecture/security/threat-model-privacy-compliance.md) → [Security architecture](architecture/security/security-architecture.md) → [Audit requirements](plans/product/requirements.md#216-audit-aud) → [Data retention](architecture/data/data-architecture.md#6-data-lifecycle)                                                                                                                                         |
| **Integrator / partner**        | [API & event contracts](architecture/api/api-and-event-contracts.md) → [Extensibility](architecture/system/extensibility.md) → [Service catalog](architecture/system/service-catalog.md) → [Security](architecture/security/security-architecture.md)                                                                                                                                                                                                       |
| **Customer success / training** | [Vision & scope](plans/product/vision-and-scope.md) → [Requirements](plans/product/requirements.md) → [SDLC pilot & UAT](plans/delivery/sdlc-plan.md#phase-6-pilot-uat) → [Roadmap](plans/roadmap/roadmap-risks-cost.md) → [Operations](architecture/domain/operations-and-engagement.md)                                                                                                                                                                 |

### By SDLC phase

| Phase              | Primary reading                                                                                                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0 Discovery**    | [Vision](plans/product/vision-and-scope.md), [Roadmap & risks](plans/roadmap/roadmap-risks-cost.md), [Compliance matrix](architecture/security/threat-model-privacy-compliance.md#10-compliance-matrix)                                                                                                 |
| **1 Architecture** | [Full context](architecture/system/full-context.md), [System architecture](architecture/system/system-architecture.md), [Service catalog](architecture/system/service-catalog.md), [Data architecture](architecture/data/data-architecture.md), [Security architecture](architecture/security/security-architecture.md) |
| **2 Foundation**   | [Monorepo](architecture/system/monorepo-and-tooling.md), [Multi-tenancy](architecture/system/multi-tenancy.md), [Identity](architecture/security/identity-and-access.md), [CI/CD](operations/cicd-environments-infrastructure.md), [Observability](operations/observability-sre-dr.md)                      |
| **3 Core MVP**     | [Domain model](architecture/domain/domain-model.md), [Academics](architecture/domain/academics-and-assessment.md), [Finance](architecture/domain/finance.md), [Core schema](architecture/data/schema-core.md), [Finance schema](architecture/data/schema-finance-assessment.md), [API](architecture/api/api-and-event-contracts.md)                 |
| **4 Expansion**    | [Operations & engagement](architecture/domain/operations-and-engagement.md), [Operations schema](architecture/data/schema-operations.md), [Extensibility](architecture/system/extensibility.md), [Frontend](architecture/system/frontend-architecture.md)                                                           |
| **5 Hardening**    | [Security architecture](architecture/security/security-architecture.md), [Threat model](architecture/security/threat-model-privacy-compliance.md), [Test strategy](testing/test-strategy.md), [Observability & DR](operations/observability-sre-dr.md)                                                    |
| **6 Pilot & UAT**  | [SDLC phase 6](plans/delivery/sdlc-plan.md#phase-6-pilot-uat), [Test strategy UAT](testing/test-strategy.md#14-uat), [Data migration](plans/delivery/sdlc-plan.md#15-data-migration-strategy)                                                                                                      |
| **7 GA & operate** | [Observability & DR](operations/observability-sre-dr.md), [Roadmap](plans/roadmap/roadmap-risks-cost.md), [Security](architecture/security/security-architecture.md), [Compliance](architecture/security/threat-model-privacy-compliance.md)                                                                    |

## 4. Fast lookup — “I need to know…”

| Question                                      | Document                                                                                                                      |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| What are we building, and for whom?           | [Vision & scope](plans/product/vision-and-scope.md)                                                                              |
| What is actually implemented?                 | [Master action checklist](plans/delivery/action-checklist.md)                                                                        |
| What must the system do?                      | [Requirements](plans/product/requirements.md)                                                                                    |
| What does this term mean?                     | [Glossary](plans/product/glossary.md)                                                                                            |
| How does everything fit together?             | [Full context](architecture/system/full-context.md)                                                                               |
| Which service owns this capability?           | [Service catalog](architecture/system/service-catalog.md)                                                                         |
| How do services talk to each other?           | [Integration & events](architecture/system/integration-and-events.md)                                                             |
| What are the tables and constraints?          | [Core](architecture/data/schema-core.md) · [Finance](architecture/data/schema-finance-assessment.md) · [Operations](architecture/data/schema-operations.md) |
| How is tenant data isolated?                  | [Multi-tenancy](architecture/system/multi-tenancy.md)                                                                             |
| How do hostnames map to tenants and sessions? | [Domain-scoped sessions](architecture/system/multi-tenancy.md#41-domain-scoped-sessions-implemented-pattern)                      |
| How does Drizzle / migration generation work? | [Drizzle & migrations](architecture/data/drizzle-and-migrations.md)                                                                     |
| How do users log in and get permissions?      | [Identity & access](architecture/security/identity-and-access.md)                                                                       |
| How is the platform secured?                  | [Security architecture](architecture/security/security-architecture.md)                                                                 |
| What are the threats and privacy rules?       | [Threat model & compliance](architecture/security/threat-model-privacy-compliance.md)                                                   |
| How do we test it?                            | [Test strategy](testing/test-strategy.md)                                                                                  |
| How do I test everything by hand?             | [End-to-end testing guide](testing/end-to-end-testing.md) |
| How do I test each type of school?            | [Testing each type of school](testing/school-types.md) |
| How do we deploy and roll back?               | [CI/CD & infrastructure](operations/cicd-environments-infrastructure.md)                                                       |
| How do we host and migrate the services?      | [Hosting & deployment](guides/hosting-services.md)                                                                         |
| How do we monitor and recover?                | [Observability, SRE & DR](operations/observability-sre-dr.md)                                                                  |
| When do we ship, and what gates?              | [SDLC plan](plans/delivery/sdlc-plan.md)                                                                                             |
| What is built next, and in which order? | [Feature roadmap](plans/roadmap/feature-roadmap.md) |
| How does it work without internet? | [ADR-0014](adr/0014-offline-first.md) |
| What does it cost and what can go wrong?      | [Roadmap, risks & cost](plans/roadmap/roadmap-risks-cost.md)                                                                     |
| Why was this decision made?                   | [ADR index](adr/README.md)                                                                                                    |
| Where is X in the code?                       | [Code navigation guide](guides/code-guide.md)                                                                                        |
| How do services authenticate to each other?   | [ADR-0013](adr/0013-internal-service-authentication.md)                                                                       |
| How do partners extend it?                    | [Extensibility](architecture/system/extensibility.md)                                                                             |
| How do I call the API / subscribe to events?  | [API & event contracts](architecture/api/api-and-event-contracts.md)                                                                    |
| How do I see a service's live API contract?   | [Service API explorer](architecture/api/service-api-index.md), `/docs` or `pnpm apis`                                                   |
| How does the frontend work?                   | [Frontend architecture](architecture/system/frontend-architecture.md)                                                             |

## 5. Complete document index

### Product plans (`plans/product`)

| Document                                         | Purpose                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| [Vision & scope](plans/product/vision-and-scope.md) | Problem, vision, personas, institution types, capability map, success measures |
| [Requirements](plans/product/requirements.md)       | Functional and non-functional requirements with IDs and acceptance criteria    |
| [Glossary](plans/product/glossary.md)               | Ubiquitous language for domain and platform terms                              |

### System architecture (`architecture/system`)

| Document                                                           | Purpose                                                                 |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [Full context](architecture/system/full-context.md)                    | One-page context map of actors, edge, services, data, external systems  |
| [Cloudflare review](architecture/system/cloudflare-platform-review.md) | Review of the supplied plan, corrections, Cloudflare responsibility map |
| [System architecture](architecture/system/system-architecture.md)      | Principles, C4 views, flows, failure modes, capacity, cells             |
| [Service catalog](architecture/system/service-catalog.md)              | Bounded contexts, ownership, APIs, events, SLOs, phases                 |
| [Monorepo & tooling](architecture/system/monorepo-and-tooling.md)      | Repo layout, strict TS, layering, boundaries, build, generators         |
| [Integration & events](architecture/system/integration-and-events.md)  | Service calls, outbox/inbox, Queues, Workflows, DO, webhooks            |
| [Multi-tenancy](architecture/system/multi-tenancy.md)                  | Isolation modes, RLS, Hyperdrive, provisioning, residency, quotas       |
| [Extensibility](architecture/system/extensibility.md)                  | Config, custom fields, workflows, webhooks, Workers for Platforms       |
| [Frontend architecture](architecture/system/frontend-architecture.md)  | Nuxt apps, BFF, session, design system, a11y, offline                   |

### Domain (`architecture/domain`)

| Document                                                          | Purpose                                                                          |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Domain model](architecture/domain/domain-model.md)                         | Contexts, aggregates, invariants, ERDs, lifecycles                               |
| [Academics & assessment](architecture/domain/academics-and-assessment.md)   | Academic structures, grading, GPA, transcripts, progression                      |
| [Finance](architecture/domain/finance.md)                                   | Billing, payments, ledger, reconciliation, payroll, procurement                  |
| [Operations & engagement](architecture/domain/operations-and-engagement.md) | Attendance, timetable, library, transport, hostel, inventory, health, LMS, comms |

### Data (`architecture/data`)

| Document                                                            | Purpose                                                                                |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [Data architecture](architecture/data/data-architecture.md)                   | Stores, ownership, cells, classification, retention, DR, analytics                     |
| [Drizzle & migrations](architecture/data/drizzle-and-migrations.md)           | Drizzle v1 RC, schema, migrations, Drizzle Kit MCP, seed                               |
| [DB conventions](architecture/data/database-conventions.md)                   | Naming, keys, types, RLS, indexes, migrations, query rules                             |
| [Core schema](architecture/data/schema-core.md)                               | DDL: tenancy, identity, authorization, academic, admissions, student                   |
| [Finance & assessment schema](architecture/data/schema-finance-assessment.md) | DDL: billing, payments, ledger, assessment, report cards, transcripts                  |
| [Operations schema](architecture/data/schema-operations.md)                   | DDL: attendance, scheduling, library, transport, hostel, inventory, health, LMS, comms |

### Security (`architecture/security`)

| Document                                                                             | Purpose                                                          |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| [Security architecture](architecture/security/security-architecture.md)                        | Edge, app, service, data, supply chain, audit, incident response |
| [Identity & access](architecture/security/identity-and-access.md)          | Self-hosted auth, sessions, optional SSO, RBAC/ABAC/ReBAC, break-glass |
| [Threat model, privacy & compliance](architecture/security/threat-model-privacy-compliance.md) | STRIDE, attack trees, top risks, privacy, compliance matrix      |

### API (`architecture/api`)

| Document                                                   | Purpose                                                           |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| [API & event contracts](architecture/api/api-and-event-contracts.md) | REST standards, errors, pagination, idempotency, webhooks, events |
| [Service API explorer](architecture/api/service-api-index.md)        | Generated OpenAPI + Swagger UI at `/docs` for each service        |

### Delivery plans (`plans/delivery`, `plans/roadmap`)

| Document | Purpose |
| --- | --- |
| [SDLC plan](plans/delivery/sdlc-plan.md)                                                     | Phases, gates, RACI, quality gates, data migration, launch checklist     |
| [Phase 2 status](plans/delivery/phase-2-status.md)                                           | Current foundation checklist, evidence and next increments               |
| [Master action checklist](plans/delivery/action-checklist.md)                                | Every app action, by module and persona, with current status             |
| [Feature roadmap](plans/roadmap/feature-roadmap.md) | Modules per school type, the stages and their features, open decisions |
| [Roadmap, risks & cost](plans/roadmap/roadmap-risks-cost.md)                             | Waves, milestones, risk register, cost model, KPIs                       |

### Guides (`guides`)

| Document | Purpose |
| --- | --- |
| [Code navigation guide](guides/code-guide.md) | Where each feature lives in the code, and its rules |
| [Hosting & deployment](guides/hosting-services.md)                                 | Local run, DB migration, deploy order, service bindings, troubleshooting |

### Testing (`testing`)

| Document | Purpose |
| --- | --- |
| [Test strategy](testing/test-strategy.md)                                          | Pyramid, Workers tests, contracts, E2E, a11y, load, security, UAT        |
| [End-to-end testing guide](testing/end-to-end-testing.md) | Manual run through every feature, with expected results |
| [Testing each type of school](testing/school-types.md) | Nine ready-made schools with Excel files, steps and expected results |
| [Expected results](testing/test-data/README.md) | What each ready-made school should show: counts, marks, grades, invoice totals |

### Operations (`operations`)

| Document | Purpose |
| --- | --- |
| [CI/CD, environments & infrastructure](operations/cicd-environments-infrastructure.md) | Environments, Terraform/Wrangler, pipeline, rollback, cost               |
| [Observability, SRE & DR](operations/observability-sre-dr.md)                          | SLIs/SLOs, telemetry, alerting, on-call, backup, failover                |

### Decisions (`adr`)

| Document                                             | Purpose                                     |
| ---------------------------------------------------- | ------------------------------------------- |
| [ADR index](adr/README.md)                           | Process, template and all decisions         |
| [0001](adr/0001-microservices-in-a-monorepo.md)      | Microservices in a monorepo                 |
| [0002](adr/0002-cloudflare-workers-and-nitro.md)     | Cloudflare Workers + Nitro                  |
| [0003](adr/0003-postgres-hyperdrive-and-rls.md)      | PostgreSQL + Hyperdrive + RLS               |
| [0004](adr/0004-queues-workflows-durable-objects.md) | Queues, Workflows, Durable Objects          |
| [0005](adr/0005-managed-identity-and-cedar.md)       | Managed identity + Cedar/ReBAC (identity/sessions superseded by 0012; Cedar/ReBAC in force) |
| [0006](adr/0006-nuxt-bff-frontend.md)                | Nuxt BFF frontend                           |
| [0007](adr/0007-wrangler-terraform-and-gitops.md)    | Wrangler + Terraform + GitOps               |
| [0008](adr/0008-rest-openapi-and-event-contracts.md) | REST/OpenAPI + event contracts              |
| [0009](adr/0009-phased-service-delivery.md)          | Phased service delivery                     |
| [0010](adr/0010-no-d1-for-core-data.md)              | No D1 for core data                         |
| [0011](adr/0011-strict-typescript-policy.md)         | Strict TypeScript policy                    |
| [0012](adr/0012-self-hosted-auth-nuxt-auth-utils.md) | Self-hosted auth with nuxt-auth-utils       |
| [0013](adr/0013-internal-service-authentication.md)  | Internal service authentication             |
| [0014](adr/0014-offline-first.md)                  | Offline first                               |
| [0015](adr/0015-fewer-services.md)                 | Fewer services                              |

## 6. Conventions for using the map

- **Start broad, then narrow:** context → architecture → your domain → schema/API.
- **Follow requirement IDs:** every `MUST` has tests and release evidence.
- **Check the ADR before changing a cross-cutting decision.**
- **A document without an owner is a defect** — see [governance](README.md#2-document-governance).
- **Docs change with code:** if a PR changes behaviour, it updates the map, contract or runbook.
