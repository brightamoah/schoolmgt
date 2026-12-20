# Phase 2 — Foundation Status

> **Status:** In progress · **Owner:** Platform Engineering · **Updated:** 2026-12-20
>
> This is the working checklist for the walking skeleton. A checked item has code, CI or runtime
> evidence; it is not "planned". For the full product surface, see the
> [master action checklist](action-checklist.md), which must agree with this file.

## 1. Completed

| Item                           | Evidence                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pnpm + Turborepo workspace     | Root `pnpm-workspace.yaml` (`apps/*`, `services/*`, `packages/*`), `turbo.json`                                                                                          |
| Nuxt portal                    | `apps/portal/`: auth pages, admin mail settings, i18n (en/fr/es), Nuxt UI                                                                                                |
| Root strict TypeScript base    | `tsconfig.base.json`; `pnpm typecheck`                                                                                                                                    |
| Shared packages                | `@athena/contracts`, `@athena/platform`, `@athena/domain-kit`, `@athena/database`; tests under `test/`                                                                   |
| Seven service Workers + portal | `gateway`, `tenant`, `identity`, `authorization`, `audit`, `notification`, `translation` + `apps/portal`                                                                  |
| Health + metadata routes       | `/health`, `/` on every service; `/api/v1/health` on gateway                                                                                                              |
| Security headers               | Services: middleware; portal: `routeRules` (`nosniff`, `DENY` framing, `strict-origin-when-cross-origin`, `permissions-policy`)                                            |
| Internal service auth (ph. 1)  | `x-athena-internal-token` on every `/internal/**` route, constant-time; `workers_dev`/`preview_urls` off ([ADR-0013](../adr/0013-internal-service-authentication.md))   |
| OpenAPI in dev only            | `openAPI.production: false` in every service; `/openapi.json` + `/docs` only under `nitro dev`; `pnpm apis` lists local URLs                                             |
| Drizzle v1 RC + MCP            | `@athena/database`, schema by entity, migrations, `db:doctor`, `db:mcp`; see [Drizzle guide](../03-data/drizzle-and-migrations.md)                                        |
| RLS                            | Migration `20261220151523_tenant_rls_and_locale`: enabled + forced on memberships, sessions, auth_tokens, mail_settings; `withTenant`; CI asserts zero rows without context |
| Self-hosted auth               | Signup (uniform), verify email, resend, login, logout, forgot/reset, change password; PBKDF2 100k; hashed single-use tokens                                                |
| Session re-validation          | Portal `01.session.ts` checks identity on every request (30 s cache); live role applied; `replaceUserSession` on login                                                    |
| Rate limiting                  | `AUTH_RATE_LIMITER` per IP + per subject on all auth endpoints and admin mail test; fail closed outside dev                                                               |
| Domain tenant resolution       | Verified domains of open tenants only; 60 s host cache; session tenant mismatch is cleared                                                                                |
| Tenant SMTP + default SMTP     | Admin mail settings with test send; host/port rules; AES-256-GCM with HKDF + AAD + key versions                                                                           |
| UUIDv7                         | `uuidv7()` DB default; `uuidV7Schema` rejects v4                                                                                                                          |
| CI                             | `.github/workflows/ci.yml`: i18n check, lint, typecheck, test, build, Wrangler dry-run (gateway, identity, tenant, notification, translation, portal), Postgres 18 RLS job |

## 2. Verification commands

```bash
pnpm install
pnpm i18n:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm db:migrate && pnpm db:doctor
pnpm apis

cd services/gateway && pnpm exec wrangler deploy --dry-run --outdir .wrangler-dry
cd apps/portal && pnpm exec wrangler deploy --dry-run --outdir .wrangler-dry
```

**Current local blockers (2026-12-20):**

- `pnpm db:migrate` must still be applied to the shared Neon dev database for the
  `tenant_rls_and_locale` migration; until then the dev database has no RLS and `default_locale` is
  still `text`.
- The dev database uses `neondb_owner` (`BYPASSRLS`), so RLS is not enforced locally even after the
  migration; create an `athena_app` role to test isolation.
- `pnpm i18n:check` currently fails until `pnpm i18n:sync` is run with `translation-service`
  running and valid Azure Translator credentials.

## 3. Next increments

| #   | Increment                                 | Exit criteria                                                                                                     |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | Hyperdrive + app role in every environment | Hyperdrive configs with caching disabled, runtime as `athena_app`, `db:doctor` clean in dev/staging/prod         |
| 2   | Tenant provisioning vertical slice        | `POST /internal/v1/tenants` creates tenant + institution + admin invite; idempotent; audited                      |
| 3   | Identity hardening                        | MFA for staff, Turnstile, lockout/backoff, auth audit events, DO/KV revocation, self-signup role decision         |
| 4   | Authorization PDP                         | Permission catalog; Cedar/ReBAC decision endpoint; deny-by-default tests                                          |
| 5   | Internal auth phase 2                     | Dual-token rotation, then per-caller signed tokens ([ADR-0013](../adr/0013-internal-service-authentication.md)); gateway bindings with timeout/circuit breaker |
| 6   | Audit pipeline                            | Outbox → Queue → audit sink; hash chain; tamper-evident archive path                                              |
| 7   | Async notification                        | Queue-backed mail delivery; SPF/DKIM verification for tenant From domains; DNS private-range check for SMTP hosts |
| 8   | Terraform + preview environments          | Cloudflare account resources, preview Worker names, branch database, cleanup                                      |

## 4. Decisions blocking the next increment

| Decision                                                          | Owner              | Needed for  |
| ----------------------------------------------------------------- | ------------------ | ----------- |
| Launch region / cell topology                                     | CTO                | Increment 1 |
| Self-signup role selection (learner/guardian) vs "no self-claim"  | Product + Security | Increment 3 |
| Password hashing long term (PBKDF2 100k vs Argon2id WASM)         | Security           | Increment 3 |

## 5. Not yet implemented / known limitations

- Audit events for auth actions; MFA; Turnstile/CAPTCHA; account lockout/backoff beyond rate limits.
- Hyperdrive binding configuration (services use `NITRO_DATABASE_URL`).
- SPF/DKIM verification of tenant From domains; DNS-rebinding/private-IP checks for SMTP hosts.
- Argon2id; internal token rotation tooling (dual-token window); per-caller signed service tokens.
- Session/token invalidation after a PITR restore is a manual runbook step, not automated.
- Mail is sent synchronously inside the auth request (best effort, 15 s timeout).
- Session revocation and role changes take effect within ≤ 30 s (per-isolate cache); tenant
  suspension within ≤ 60 s.
- Only identity, notification and tenant tables exist; other business APIs are still missing.
- Gateway service bindings are declared but not called.
- CI does not yet run a full auth E2E against a seeded database.
