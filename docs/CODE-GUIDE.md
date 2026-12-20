# Code navigation guide

A map of the Athena monorepo: where things live, how a request flows, and where to make common
changes. Rules that every change must follow are in [`AGENTS.md`](../AGENTS.md); architecture and
decisions are in the rest of [`docs/`](README.md).

## 1. Repository layout

```text
apps/
  portal/                 Nuxt 4 portal + BFF (public Worker). Browser talks only to this.
services/                 Nitro Workers. Internal services are binding-only (workers_dev: false).
  gateway/        :3001   Public edge API (stub: health, routing placeholder)
  tenant/         :3002   Host → tenant resolution
  identity/       :3003   Users, memberships, sessions, self-hosted auth
  authorization/  :3004   Stub (Cedar/ReBAC later)
  audit/          :3005   Stub (audit events later)
  notification/   :3006   Transactional email, tenant SMTP settings
  translation/    :3007   Azure Translator proxy for `pnpm i18n:sync`
packages/
  contracts/              Zod schemas + inferred types shared by every app and service
  database/               Drizzle schema, relations, migrations, client, seed, doctor
  platform/               Runtime-neutral helpers: passwords, secret crypto, internal auth, errors
  domain-kit/             Result type, DomainError, uuidv7()
docs/                     Product, architecture, data, security, API, SDLC, DevOps, ADRs
.github/workflows/ci.yml  Lint, typecheck, test, build, Worker dry-runs, Postgres + RLS job
```

Each service has the same shape:

```text
services/<name>/
  nitro.config.ts         preset cloudflare-module, runtimeConfig (NITRO_* env), dev-only OpenAPI
  wrangler.jsonc          Worker name, bindings, workers_dev: false (internal services)
  scripts/validate-env.mjs  pre-start env check for `pnpm dev`
  src/
    middleware/security.ts      security headers on every response
    middleware/internalAuth.ts  401 for /internal/** without x-athena-internal-token
    plugins/00.validateEnv.ts   fails start when required runtime config is missing
    routes/                     file-based routes; internal API under routes/internal/v1/**
    queries/<schema>/<entity>.ts  every database query (relational API first)
    utils/                      service helpers (db, mail, tokens, …)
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
| Admin guard | `apps/portal/server/utils/admin.ts` (`requireTenantAdmin`) |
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

Passwords: `packages/platform/src/password.ts` (PBKDF2-SHA256, 100,000 iterations).

## 4. Data layer

| What | Where |
|---|---|
| Table definitions (one file per entity) | `packages/database/src/schema/<schema>/<entity>.ts` |
| Row-level security policy helper | `packages/database/src/schema/shared/tenantIsolation.ts` |
| Relations (defined once) | `packages/database/src/relations.ts` |
| Migrations (generated, plus FORCE RLS) | `packages/database/migrations/*/migration.sql` |
| Client, transactions, tenant/user context | `packages/database/src/client.ts` |
| Demo seed / health check | `packages/database/src/seed.ts`, `src/doctor.ts` |

Schemas: `tenant` (tenants, domains — global), `identity` (users — global; memberships, sessions,
auth_tokens — RLS), `notification` (mail_settings — RLS).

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
  layouts/          default, auth
  middleware/auth.ts               client redirect to the localised login page
  utils/errorMessage.ts            API error code → apiErrors.<CODE> translation
server/
  middleware/       00.tenant, 01.session
  api/              auth/*, admin/mail-settings*, tenant/context, health, debug (dev only)
  utils/            services, tenant, session, admin, rateLimit, request, paths
  plugins/00.validateEnv.ts        NUXT_APP_SECRET, NUXT_INTERNAL_SERVICE_TOKEN, service URLs
i18n/locales/en.json               the only authored locale (fr/es generated)
```

## 7. Notification service

`services/notification/src/`:

- `routes/internal/v1/mail/send.post.ts`: send a template for a tenant.
- `routes/internal/v1/mail/settings.{get,put}.ts`, `settings/test.post.ts`: tenant SMTP.
- `utils/mailConfig.ts`: tenant SMTP if active, otherwise the platform default.
- `utils/keyring.ts`: encryption keys and the tenant-bound AAD.
- `utils/mailer.ts`: `worker-mailer` over Workers sockets; logs instead in Node dev.
- `utils/templates.ts`: HTML and text for every `MailTemplate`.

## 8. Environment variables

| Where | Variable | Notes |
|---|---|---|
| all services | `NITRO_INTERNAL_SERVICE_TOKEN` | 32+ chars; same value everywhere |
| portal | `NUXT_INTERNAL_SERVICE_TOKEN` | equals the services' token |
| portal | `NUXT_APP_SECRET` | 32+ chars; nuxt-auth-utils derives the cookie sealing key from it |
| portal | `NUXT_*_SERVICE_URL` | dev only; production uses service bindings |
| tenant, identity, notification | `NITRO_DATABASE_URL` | dev; production uses `HYPERDRIVE` |
| identity | `NITRO_NOTIFICATION_SERVICE_URL` | dev; production uses the `NOTIFICATION` binding |
| notification | `NITRO_MAIL_ENCRYPTION_KEY`, `…_KEY_VERSION`, `…_PREVIOUS_KEYS` | SMTP password keyring |
| notification | `NITRO_DEFAULT_SMTP_*`, `NITRO_DEFAULT_MAIL_FROM_*` | platform fallback SMTP (port 465 or 587) |
| translation | `NITRO_AZURE_TRANSLATOR_KEY`, `…_REGION`, `…_ENDPOINT` | Azure Translator |
| CLI only | `DATABASE_URL`, `ATHENA_ALLOW_SEED`, `ATHENA_SEED_ADMIN_PASSWORD` | Drizzle Kit, seed, doctor |

Every `.env.example` lists its service's variables.

## 9. Where to make common changes

| Task | Steps |
|---|---|
| New table | schema file in `packages/database/src/schema/<schema>/` → export from that folder's `index.ts` → relations in `relations.ts` → `tenantIsolationPolicy` if tenant-scoped → `pnpm db:generate` → add FORCE RLS to the migration → `pnpm db:migrate` |
| New internal endpoint | contracts schema (public + `WithTenant` variant) → query module → `routes/internal/v1/...` with `readValidatedBody` and `withTenant` → `defineRouteMeta` |
| New portal API | `apps/portal/server/api/...` → validate with contracts → `enforceRateLimit` for auth-like actions → `callService` |
| New page | `app/pages/...` with `definePageMeta` → components in `app/components/<domain>/` → English strings in `en.json` → `pnpm i18n:sync` |
| New mail template | add to `mailTemplateSchema` → case in `notification/src/utils/templates.ts` |
| New error message | return a stable `statusMessage` code → add `apiErrors.<CODE>` to `en.json` |

## 10. Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | all apps and services |
| `pnpm lint` / `pnpm lint:fix` | ESLint (antfu) across the repo |
| `pnpm typecheck` / `pnpm test` / `pnpm build` | Turbo pipelines |
| `pnpm db:generate` / `db:migrate` / `db:doctor` / `db:seed` / `db:studio` | database |
| `pnpm i18n:sync` / `i18n:check` | generate and check fr/es (needs the translation service) |
| `pnpm apis` | list service APIs |
