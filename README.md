# Athena School Management Platform

A multi-tenant, API-first, event-driven school management platform for **every education level** —
creche and nursery, primary, secondary, TVET, college and university — designed for production scale
(1M daily active users, 100k peak concurrent sessions) on **Cloudflare**.

> **Current state:** school setup, roles, admissions, learners, attendance, assessment, fees and family
> access are built; hosting and online payments are next. The production architecture, database schemas,
> security model and delivery plan live in [`docs/`](docs/README.md). The Nuxt prototype now lives in
> `apps/portal` with Nuxt UI, English/French/Spanish i18n and antfu ESLint; seven Cloudflare Workers,
> four shared packages, Drizzle v1 RC and self-hosted `nuxt-auth-utils` login are in place with CI and
> Wrangler validation.

## Start here

| Audience          | Document                                                                                                                                                                                                                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Everyone          | [Documentation index](docs/README.md) · **[Navigation map](docs/NAVIGATION.md)**                                                                                                                                                              |
| Progress          | [Master action checklist](docs/plans/delivery/action-checklist.md)                                                                                                                                                                                   |
| Big picture       | [Full context diagram](docs/architecture/system/full-context.md)                                                                                                                                                                                  |
| Product / scope   | [Vision & scope](docs/plans/product/vision-and-scope.md) · [Requirements](docs/plans/product/requirements.md)                                                                                                                                       |
| Architecture      | [System architecture](docs/architecture/system/system-architecture.md) · [Service catalog](docs/architecture/system/service-catalog.md)                                                                                                               |
| Cloudflare review | [Review of the supplied implementation plan](docs/architecture/system/cloudflare-platform-review.md)                                                                                                                                              |
| Auth & tenancy    | [Identity & access](docs/architecture/security/identity-and-access.md) · [Drizzle & migrations](docs/architecture/data/drizzle-and-migrations.md) · [Domain-scoped sessions](docs/architecture/system/multi-tenancy.md#41-domain-scoped-sessions-implemented-pattern) |
| Engineering       | [Monorepo & tooling](docs/architecture/system/monorepo-and-tooling.md) · [DB conventions](docs/architecture/data/database-conventions.md)                                                                                                                   |
| Security          | [Security architecture](docs/architecture/security/security-architecture.md) · [Identity & access](docs/architecture/security/identity-and-access.md)                                                                                                             |
| Delivery          | [SDLC plan](docs/plans/delivery/sdlc-plan.md) · [Roadmap, risks & cost](docs/plans/roadmap/roadmap-risks-cost.md) · [Hosting](docs/guides/hosting-services.md)                                                                                       |
| Decisions         | [ADRs](docs/adr/README.md)                                                                                                                                                                                                                    |

## Target architecture in one view

```mermaid
flowchart LR
  U[Web · PWA · mobile · partners] --> E[Cloudflare edge<br/>DNS · CDN · WAF · DDoS · bot]
  E --> G[Gateway Worker<br/>JWT · tenant · quotas]
  G --> A[Apps/BFF<br/>Nuxt 4]
  A --> S[Domain Workers<br/>academic · student · finance · ...]
  S <--> D[Durable Objects]
  S --> Q[Queues + DLQ]
  Q --> S
  S --> W[Workflows]
  S --> K[KV cache]
  S --> R[R2]
  S --> H[Hyperdrive] --> P[(PostgreSQL)]
  S --> AI[AI Gateway · Vectorize]
```

- **Microservices in a monorepo** — independently deployed Nitro Workers, service bindings for sync,
  Queues for async, Workflows for long-running work, Durable Objects for coordination.
- **PostgreSQL is the source of truth** — schema per service, Hyperdrive, RLS + explicit tenant
  predicates.
- **Cloudflare-native** — WAF, Turnstile, API Shield, R2, Queues, Workflows, DO, Hyperdrive,
  Analytics Engine, Logpush, Images, Stream, AI Gateway.
- **Deliberate exceptions** — PostgreSQL and money/messaging providers are outside Cloudflare, with
  documented reasons and exit paths. Authentication is self-hosted, not a managed CIAM dependency.

## Repository today

```text
apps/
└── portal/                 Nuxt 4.7 BFF (Nuxt 5 behaviour, Nitro v3) + Nuxt UI, en/fr/es i18n, antfu ESLint
services/
├── gateway/                edge router skeleton (health, OpenAPI, Swagger UI)
├── tenant/                 host → tenant resolution, institutions and campuses
├── identity/               auth, users, sessions, verification, password reset
├── notification/           worker-mailer SMTP, per-tenant SMTP settings, templates
├── translation/            DeepL gateway for app-wide translation
├── academic/               academic years, terms, levels, programmes, subjects, classes
├── authorization/          authorization skeleton
└── audit/                  audit skeleton
packages/
├── contracts/              shared API/health/auth types and Zod schemas
├── database/               Drizzle v1 RC schema, migrations, seed, MCP config
├── platform/               errors, problem details, security headers, password hashing
└── domain-kit/             Result, DomainError, UUIDv7
docs/                       plans, architecture, adr, guides, testing, operations
.github/workflows/ci.yml    lint, typecheck, test, build, Wrangler validation
.github/workflows/deploy.yml  deploy staging or production, by hand or after CI
```

The seven services expose health, security headers, service metadata, generated OpenAPI and Swagger UI.
`tenant-service` resolves hosts to tenants; `identity-service` owns self-hosted credentials,
memberships, sessions, email verification and password reset; `notification-service` owns SMTP
selection and delivery; `translation-service` owns DeepL access. The Nuxt BFF uses
`nuxt-auth-utils` for host-only sessions. The next increment is RLS/`withTenant`, tenant provisioning
and authorization decisions.

## Development

```bash
pnpm install
pnpm dev                 # portal :3000 + services :3001-:3008 via Turborepo
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm apis                # list each service's Swagger UI, OpenAPI and health URL
# Swagger UI: http://localhost:3001/docs

# one Worker
pnpm --filter @athena/gateway dev
```

## Database & self-hosted auth

```bash
# 1. Start Postgres and set NITRO_DATABASE_URL in services/{tenant,identity,notification}/.env
#    (also set DATABASE_URL for Drizzle CLI/seed)
#    Every service and the portal share one internal token:
#    NITRO_INTERNAL_SERVICE_TOKEN (services) = NUXT_INTERNAL_SERVICE_TOKEN (portal),
#    32+ chars, e.g. openssl rand -base64 32. Calls to /internal/** without it get 401.
# 2. Create the portal env
cp apps/portal/.env.example apps/portal/.env
# set NUXT_APP_SECRET and NUXT_INTERNAL_SERVICE_TOKEN (32+ chars each)

# 3. Create the notification env (fallback SMTP + encryption key)
cp services/notification/.env.example services/notification/.env

# 4. Create the translation env (DeepL API key)
cp services/translation/.env.example services/translation/.env

# 5. Apply schema and seed the demo tenant/admin
pnpm db:migrate
pnpm db:doctor   # warns when the runtime role bypasses row-level security
pnpm db:seed     # local databases only; keeps an existing admin password unless --reset-admin-password

# 6. Run everything
pnpm dev
```

Open `http://akoma.localhost:3000/auth/login` with:

```text
admin@akoma.localhost
ChangeMe123!
```

The demo tenant has self-service signup enabled. The auth surface includes signup, email
verification, resend verification, forgot password, reset password and change password. The
notification service uses the application SMTP until a school saves its own SMTP in
**Admin → Institution email settings**.

The seed maps `localhost`, `127.0.0.1`, `[::1]`, `akoma.localhost` and `admin.akoma.localhost` to the demo tenant. Cookies are
host-only, so each tenant domain gets a separate session. See
[Drizzle & migrations](docs/architecture/data/drizzle-and-migrations.md) and
[domain-scoped sessions](docs/architecture/system/multi-tenancy.md#41-domain-scoped-sessions-implemented-pattern).
New to the code? Start with the [code navigation guide](docs/guides/code-guide.md).

### Frontend conventions

- **Nuxt UI first.** Use Nuxt UI components; create a custom component only when no equivalent exists.
- **Layouts + page meta:** pages set `pageTitle`, `pageDescription`, `pageWidth` and `middleware` with
  `definePageMeta()`; the default layout renders the header and content width.
- **Component names include their folder:** `components/auth/loginForm.vue` is `<AuthLoginForm>`.
- **i18n:** English is the only authored locale. Edit `apps/portal/i18n/locales/en.json`, start the
  translation service, then run `pnpm i18n:sync` to generate French and Spanish. Canonical and
  `hreflang` links use the incoming tenant host; `NUXT_PUBLIC_I18N_BASE_URL` is only a fallback.
- **Zod schemas** live in `packages/contracts/src/schemas/<domain>/<entity>.ts`, never in routes.
- **Lint:** `pnpm lint` runs the root antfu config plus the Nuxt ESLint config. Use `pnpm lint:fix`.
- **Navigation:** page data is loaded lazily with skeletons; host-to-tenant resolution is cached and
  `<NuxtLoadingIndicator />` provides route feedback.

Validate a Cloudflare bundle without deploying:

```bash
cd services/gateway
pnpm exec wrangler deploy --dry-run --outdir .wrangler-dry
```

## Troubleshooting: `relation "tenant.domains" does not exist`

The service reached Postgres but the schema was not applied to that database. Run:

```bash
DATABASE_URL='postgres://...' pnpm db:doctor
DATABASE_URL='postgres://...' pnpm db:migrate
DATABASE_URL='postgres://...' pnpm db:doctor
DATABASE_URL='postgres://...' pnpm db:seed
```

Make sure `DATABASE_URL` (CLI) and `NITRO_DATABASE_URL`/`HYPERDRIVE` (service) point at the same
database. For Neon, use the **direct** URL for migrations and the pooled URL only for runtime. Full
steps: [Hosting & deployment](docs/guides/hosting-services.md).

## Non-negotiables

1. Tenant isolation in depth (token → gateway → service → SQL → RLS → storage).
2. Every write auditable; every financial/grading record immutable or versioned.
3. Every sync call has timeout/retry/circuit breaker; every consumer is idempotent.
4. No shared tables across services; integration via APIs/events only.
5. Security, privacy and accessibility are release gates.
6. Build for failure: notifications, reporting and AI can degrade without blocking enrolment,
   attendance or payments.

## Documentation governance

Docs are versioned with code and changed through pull requests. Every phase gate requires updated
docs, threat model, runbooks and API contracts. See [docs/README.md](docs/README.md) (section 2).
