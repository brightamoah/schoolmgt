# Hosting & Deployment

> **Status:** Accepted · **Owner:** Platform Engineering · **Updated:** 2026-12-20
>
> How to run each service locally, apply the database schema, and deploy the seven Workers plus the
> Nuxt portal to Cloudflare.

## 1. What runs where

| Unit                     | Runtime      | Local port | Public? | Purpose                                    |
| ------------------------ | ------------ | ---------- | ------- | ------------------------------------------ |
| `apps/portal`            | Nuxt Worker  | 3000       | Yes     | UI + BFF login/session                     |
| `services/gateway`       | Nitro Worker | 3001       | Yes     | Edge router / public API                   |
| `services/tenant`        | Nitro Worker | 3002       | No      | Host → tenant resolution                   |
| `services/identity`      | Nitro Worker | 3003       | No      | Credentials, sessions, verification, reset |
| `services/notification`  | Nitro Worker | 3006       | No      | SMTP selection, templates, delivery        |
| `services/translation`   | Nitro Worker | 3007       | No      | Azure Translator gateway                   |
| `services/authorization` | Nitro Worker | 3004       | No      | PDP / decisions                            |
| `services/audit`         | Nitro Worker | 3005       | No      | Audit trail                                |
| `packages/database`      | CLI only     | —          | —       | Drizzle schema, migrations, seed           |

Production uses **service bindings** for portal → tenant/identity/notification/translation, identity →
notification and gateway → services. Internal services must not be exposed on public routes: every
internal service's `wrangler.jsonc` sets `"workers_dev": false` and `"preview_urls": false`, and every
`/internal/**` route requires `x-athena-internal-token`
([ADR-0013](../adr/0013-internal-service-authentication.md)). Only `gateway` and the portal are public.

## 2. Prerequisites

- Cloudflare account + Wrangler logged in (`pnpm exec wrangler login`) or `CLOUDFLARE_API_TOKEN`.
- PostgreSQL 18 (Neon/RDS/Cloud SQL) with a direct (non-pooled) URL for migrations.
- Cloudflare Hyperdrive config per environment for tenant/identity/notification, **with caching
  disabled** (not yet configured in `wrangler.jsonc`).
- Two database roles: `athena_migrator` (DDL owner) and `athena_app` (runtime, `NOSUPERUSER
  NOBYPASSRLS`) — see §4.1.
- Per-environment secrets generated with `openssl rand -base64 32`: `NUXT_APP_SECRET` (session
  sealing), one internal service token
  (`NITRO_INTERNAL_SERVICE_TOKEN` = `NUXT_INTERNAL_SERVICE_TOKEN`) and the mail master key.
- DNS / custom hostnames for the portal and gateway.

## 3. Environment matrix

| Variable                         | Local                   | Production                                               |
| -------------------------------- | ----------------------- | -------------------------------------------------------- |
| `NUXT_APP_SECRET`                | `apps/portal/.env`      | Worker secret, 32+; `nuxt-auth-utils` derives the session cookie key from it |
| `NUXT_INTERNAL_SERVICE_TOKEN`    | `apps/portal/.env`      | Worker secret, 32+; same value as services' token in that environment |
| `NITRO_INTERNAL_SERVICE_TOKEN`   | every service `.env`    | Worker secret on every service, 32+; one value per environment |
| `AUTH_RATE_LIMITER`              | in-memory fallback (dev only) | Workers Rate Limiting binding in `apps/portal/wrangler.jsonc` (10 req / 60 s); missing outside dev → 503 |
| `NUXT_TENANT_SERVICE_URL`        | `http://localhost:3002` | Build placeholder; runtime uses `TENANT` binding         |
| `NUXT_IDENTITY_SERVICE_URL`      | `http://localhost:3003` | Build placeholder; runtime uses `IDENTITY` binding       |
| `NUXT_NOTIFICATION_SERVICE_URL`  | `http://localhost:3006` | Build placeholder; runtime uses `NOTIFICATION` binding   |
| `NITRO_NOTIFICATION_SERVICE_URL` | `http://localhost:3006` | Identity runtime; production uses `NOTIFICATION` binding |
| `NUXT_TRANSLATION_SERVICE_URL`   | `http://localhost:3007` | Build placeholder; runtime uses `TRANSLATION` binding |
| `NITRO_AZURE_TRANSLATOR_KEY`     | translation `.env`      | Worker secret                                    |
| `NITRO_AZURE_TRANSLATOR_REGION`  | translation `.env`      | Worker secret or var                             |
| `NITRO_AZURE_TRANSLATOR_ENDPOINT`| translation `.env`      | Optional; global Azure endpoint by default       |
| `NITRO_MAIL_ENCRYPTION_KEY`      | notification `.env`     | Worker secret, 32+ characters; HKDF master for AES-256-GCM |
| `NITRO_MAIL_ENCRYPTION_KEY_VERSION` | notification `.env` (default 1) | Worker var; version of the current master key |
| `NITRO_MAIL_ENCRYPTION_PREVIOUS_KEYS` | —                  | Worker secret during rotation: `"<version>:<key>,…"`     |
| `NITRO_DEFAULT_SMTP_*`           | notification `.env`     | Worker secrets/vars for fallback SMTP; public hostname, port 465 or 587 only |
| `NITRO_DATABASE_URL`             | service `.env`          | Optional secret; prefer `HYPERDRIVE`                     |
| `DATABASE_URL`                   | CLI only                | CLI only (not on Workers)                                |
| `HYPERDRIVE`                     | —                       | Wrangler binding (caching disabled)                      |
| `ATHENA_ALLOW_SEED`, `ATHENA_SEED_ADMIN_PASSWORD` | CLI only | Never set in production (see §4.2)            |

All runtime secrets are **validated when the server starts** (fail closed) and are **never required
at build time**; CI builds and `wrangler deploy --dry-run` run without them. `workers_dev: false` and
`preview_urls: false` are set on every internal service.

## 4. Local run

```bash
pnpm install

# 1. Database URL used by the CLI (direct connection)
export DATABASE_URL='postgres://athena:athena@localhost:5432/athena'

# 2. Service runtime URLs
# services/tenant/.env, services/identity/.env and services/notification/.env
NITRO_DATABASE_URL=$DATABASE_URL
# every service .env (same value) and apps/portal/.env as NUXT_INTERNAL_SERVICE_TOKEN
NITRO_INTERNAL_SERVICE_TOKEN=<32+ character secret>
# services/identity/.env
NITRO_NOTIFICATION_SERVICE_URL=http://localhost:3006
# services/notification/.env
NITRO_MAIL_ENCRYPTION_KEY=<32+ character secret>
NITRO_DEFAULT_SMTP_HOST=<fallback SMTP host>
NITRO_DEFAULT_SMTP_PORT=587
NITRO_DEFAULT_SMTP_USER=<fallback SMTP user>
NITRO_DEFAULT_SMTP_PASSWORD=<fallback SMTP password>
NITRO_DEFAULT_MAIL_FROM_EMAIL=<fallback From address>

# services/translation/.env
NITRO_AZURE_TRANSLATOR_KEY=<Azure Translator key>
NITRO_AZURE_TRANSLATOR_REGION=<Azure region>

# 3. Portal env
cp apps/portal/.env.example apps/portal/.env
# set NUXT_APP_SECRET, NUXT_INTERNAL_SERVICE_TOKEN,
# NUXT_TENANT_SERVICE_URL, NUXT_IDENTITY_SERVICE_URL,
# NUXT_NOTIFICATION_SERVICE_URL, NUXT_TRANSLATION_SERVICE_URL

# 4. Apply schema and seed
pnpm db:migrate
pnpm db:doctor
pnpm db:seed

# 5. Run all
pnpm dev
```

Open `http://akoma.localhost:3000/auth/login`.

`pnpm db:doctor` prints the current database, whether `tenant.tenants`, `tenant.domains`,
`identity.users` and the Drizzle migration table exist, whether the connected role is a superuser or
has `BYPASSRLS`, and whether RLS is enabled and forced on each protected table.

### 4.1 Database roles

| Role              | Attributes                   | Used for                                       |
| ----------------- | ---------------------------- | ---------------------------------------------- |
| `athena_migrator` | Owns schemas/tables; DDL     | `pnpm db:migrate`, `pnpm db:seed` (CLI only)   |
| `athena_app`      | `NOSUPERUSER NOBYPASSRLS`    | Runtime (`NITRO_DATABASE_URL` / Hyperdrive)    |

```sql
create role athena_app login password '<secret>' nosuperuser nobypassrls;
grant usage on schema tenant, identity, notification to athena_app;
grant select, insert, update, delete on all tables in schema tenant, identity, notification to athena_app;
alter default privileges for role athena_migrator in schema tenant, identity, notification
  grant select, insert, update, delete on tables to athena_app;
```

> **Neon:** the default `neondb_owner` role has `BYPASSRLS`. While services connect as
> `neondb_owner`, RLS is **not enforced** and `pnpm db:doctor` reports it. Create `athena_app` on
> the Neon branch and point `NITRO_DATABASE_URL` (and Hyperdrive) at it.

### 4.2 Seed safety

- `pnpm db:seed` refuses any database host other than `localhost`/`127.0.0.1`-style local hosts
  unless `ATHENA_ALLOW_SEED=1` is set deliberately.
- It does not change an existing admin's password unless `--reset-admin-password` is passed.
- The demo admin password can be set with `ATHENA_SEED_ADMIN_PASSWORD`; never seed staging or
  production with the default.

## 5. The error `relation "tenant.domains" does not exist`

This means the service reached Postgres, but **the migration was not applied to that database** (or
the service points at a different database than the CLI).

Check, in order:

1. **Same database?**
   ```bash
   DATABASE_URL='...' pnpm db:doctor
   ```
   Compare the database name with the one `NITRO_DATABASE_URL` points to. `localhost` and a remote
   Neon database are not the same target.
2. **Apply the schema.**
   ```bash
   DATABASE_URL='...' pnpm db:migrate
   DATABASE_URL='...' pnpm db:doctor
   ```
3. **Seed the demo tenant.**
   ```bash
   DATABASE_URL='...' pnpm db:seed
   ```
4. **Neon pooled vs direct URL.** Use the **direct** connection string for `db:migrate`; the pooled
   `-pooler` URL is for runtime traffic. A migration applied to the wrong branch/database is the
   most common cause.
5. **Partial migration.** If `tenants` exists but `domains` does not, inspect the migration journal
   and re-run from a clean dev database. Do not use `drizzle-kit push` against staging/production.
6. **Restart the service** after fixing the target/URL.

## 6. Deploy tenant/identity database access

Create a Hyperdrive config per service/environment:

```bash
cd services/tenant
pnpm exec wrangler hyperdrive create athena-tenant-prod \
  --connection-string='postgres://...'
```

Add the returned id to `services/tenant/wrangler.jsonc`:

```jsonc
"hyperdrive": [
  { "binding": "HYPERDRIVE", "id": "<hyperdrive-id>" }
]
```

Repeat for `services/identity` with its own config. The connection string must use the runtime
role `athena_app`, and **caching must be disabled** on every Hyperdrive config used by a
tenant-scoped service (Hyperdrive has no per-statement cache toggle):

```bash
pnpm exec wrangler hyperdrive update <hyperdrive-id> --caching-disabled true
```

`getDatabase(event)` prefers the Hyperdrive binding over `NITRO_DATABASE_URL`. On Workers it opens a
per-request client (max 5 connections) and closes it with `event.waitUntil`; in Node development it
keeps one pooled client per process.

For local Workers (`wrangler dev`), `NITRO_DATABASE_URL` is the fallback.

## 7. Deploy order

### 7.1 Tenant and identity

```bash
pnpm --filter @athena/tenant-service build
pnpm --filter @athena/identity-service build

cd services/tenant
pnpm exec wrangler deploy

cd ../identity
pnpm exec wrangler deploy
```

Set production names in `wrangler.jsonc` (for example `athena-tenant-prod`,
`athena-identity-prod`) or use separate `wrangler.prod.jsonc` configs.

### 7.2 Authorization and audit

```bash
pnpm --filter @athena/authorization-service build
pnpm --filter @athena/audit-service build

cd services/authorization && pnpm exec wrangler deploy
cd ../audit && pnpm exec wrangler deploy
```

### 7.3 Gateway

Update `services/gateway/wrangler.jsonc` service bindings to the production names:

```jsonc
"services": [
  { "binding": "TENANT", "service": "athena-tenant-prod" },
  { "binding": "IDENTITY", "service": "athena-identity-prod" },
  { "binding": "AUTHORIZATION", "service": "athena-authorization-prod" },
  { "binding": "AUDIT", "service": "athena-audit-prod" }
]
```

Add a public route/custom domain (for example `api.example.com`) and deploy:

```bash
pnpm --filter @athena/gateway build
cd services/gateway
pnpm exec wrangler deploy
```

### 7.4 Portal

`apps/portal/wrangler.jsonc` needs service bindings:

```jsonc
"services": [
  { "binding": "TENANT", "service": "athena-tenant-prod" },
  { "binding": "IDENTITY", "service": "athena-identity-prod" }
]
```

It also needs the `NOTIFICATION` and `TRANSLATION` bindings and the `AUTH_RATE_LIMITER` rate-limit
binding (already in `apps/portal/wrangler.jsonc`).

Set the runtime secrets (validated at start, never needed at build):

```bash
cd apps/portal
pnpm exec wrangler secret put NUXT_APP_SECRET
pnpm exec wrangler secret put NUXT_INTERNAL_SERVICE_TOKEN
```

Every internal service needs `NITRO_INTERNAL_SERVICE_TOKEN` with the same value
(`pnpm exec wrangler secret put NITRO_INTERNAL_SERVICE_TOKEN` in each service directory).

Build and deploy (no secrets are required at build time; runtime uses the service bindings):

```bash
pnpm build
pnpm exec wrangler deploy
```

Add the portal custom hostname (`akoma.example.com` or the platform domain). Tenant custom domains
are mapped through Cloudflare for SaaS and the `tenant.domains` table.

## 8. Migration discipline

- Run migrations **before** deploying the code that needs them.
- Migrations use a direct database URL and the `athena_migrator` role; runtime uses `athena_app`.
- Expand → backfill → switch → contract; never destructive in the same release.
- `drizzle-kit mcp` can generate/check but does not apply; `pnpm db:migrate` applies.
- Keep `NITRO_DATABASE_URL`/Hyperdrive target and `DATABASE_URL` pointed at the same database per
  environment.

## 9. Post-deploy smoke test

```bash
curl https://api.example.com/health
curl -o /dev/null -w '%{http_code}\n' https://api.example.com/openapi.json   # expect 404
curl -o /dev/null -w '%{http_code}\n' https://api.example.com/docs           # expect 404
curl -o /dev/null -w '%{http_code}\n' https://athena-identity-prod.<account>.workers.dev/health  # expect no response / 404
curl https://akoma.example.com/auth/login
```

Check:

- `/health` is `200`.
- `/openapi.json` and `/docs` return **404** (OpenAPI is never served in production).
- Internal services have no `workers.dev` or preview URL.
- `pnpm db:doctor` against production as `athena_app` reports no superuser/BYPASSRLS and RLS
  forced.
- Responses carry `x-content-type-options: nosniff`, `x-frame-options: DENY`,
  `referrer-policy: strict-origin-when-cross-origin` and a `permissions-policy`.
- Login resolves the host to a tenant.
- Session cookie is host-only, `HttpOnly`, `Secure`.
- A second tenant domain requires a separate login.

## 10. Troubleshooting quick reference

| Symptom                                      | Likely cause                                                   |
| -------------------------------------------- | -------------------------------------------------------------- |
| `relation "tenant.domains" does not exist`   | Migration not applied to the service's database                |
| Login returns 500 from tenant-service        | `NITRO_DATABASE_URL` missing/wrong, or schema missing          |
| `DATABASE_URL_NOT_CONFIGURED`                | No Hyperdrive binding and no `NITRO_DATABASE_URL`              |
| Portal 500 `Service TENANT returned 500`     | Tenant service DB error; check tenant logs first               |
| Portal fails to start: secret error          | `NUXT_APP_SECRET` / `NUXT_INTERNAL_SERVICE_TOKEN` missing or < 32 chars |
| `401 INTERNAL_AUTH_REQUIRED` between services | Internal token missing or different between caller and callee |
| Auth endpoints return 503 outside dev        | `AUTH_RATE_LIMITER` binding missing                            |
| Tenant rows visible without context          | Runtime role is superuser/BYPASSRLS (e.g. `neondb_owner`)      |
| Session missing on second domain             | Expected: host-only cookies are per domain                     |
| `ECONNREFUSED` on service URLs in production | Service bindings not configured; portal fell back to localhost |
| Migration says no changes but tables missing | Wrong database/URL, or direct vs pooled Neon branch            |
