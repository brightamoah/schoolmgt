# Drizzle ORM & Migrations

> **Status:** Accepted · **Owner:** Data Platform · **Version:** 1.0 · **Updated:** 2026-11-11
>
> Athena uses **Drizzle ORM v1 RC** and **Drizzle Kit** for schema, migrations and type-safe SQL.
> Drizzle Kit MCP is configured so the coding agent can inspect, generate and verify migrations
> without hand-writing SQL.

## 1. Version and rationale

| Package       | Version      | Why                                                                                |
| ------------- | ------------ | ---------------------------------------------------------------------------------- |
| `drizzle-orm` | `1.0.0-rc.5` | Current v1 RC requested for the platform; explicit, SQL-first, strong TS inference |
| `drizzle-kit` | `1.0.0-rc.5` | Matching CLI, migration generation and MCP server                                  |
| `postgres`    | `^3.4.9`     | Postgres driver compatible with Hyperdrive connection strings                      |

The v1 line is pinned exactly. Do not drift to `latest` (0.45.x) or a beta tag. Upgrade only through
an ADR after checking the v1 release notes and running the migration/schema tests.

## 2. Package layout

```text
packages/database/
├── drizzle.config.ts
├── migrations/                 generated SQL + snapshots
├── src/
│   ├── client.ts               createDatabase(connectionString) + withTenant
│   ├── relations.ts            defineRelations for relational queries
│   ├── index.ts                public exports
│   ├── seed.ts                 local demo tenant/admin
│   └── schema/
│       ├── tenant/
│       │   ├── tenants.ts      tenant.tenants + tenant.domains
│       │   └── index.ts
│       ├── identity/
│       │   ├── users.ts        identity.users + memberships
│       │   ├── sessions.ts     identity.sessions
│       │   └── index.ts
│       └── index.ts
└── package.json                db:generate / db:migrate / db:studio / db:mcp / db:seed
```

The package is a **schema and migration bundle**. Services import only their own schema tables.
There are no cross-schema foreign keys: `identity.memberships.tenant_id` references a tenant by
opaque UUID, not a cross-service FK.

## 3. Schema conventions in Drizzle v1

- Use the v1 column-builder API: `snakeCase.schema('tenant').table('tenants', t => ({ id: t.uuid() }))`.
- **Every option-like column is a PostgreSQL enum** (`status`, `role`, `type`, `state`), never
  `text` + CHECK. Define it with `snakeCase.schema(...).enum(...)`.
- `snakeCase.schema` is the naming convention: TS properties are camelCase, DB columns are snake_case.
- Schema files are split by entity: `schema/<schema>/<entity>.ts`; related tables may share a file
  (tenants + domains, users + memberships, sessions).
- IDs are `uuid` with a database default of `uuidv7()`. This requires **PostgreSQL 18+** (or a
  provider that ships the `uuidv7()` function). The service still generates UUIDv7 for inserts where
  an ID is needed before the round-trip.
- `t.uuid()` builders do not repeat snake_case names; the schema casing handles it.
- Foreign keys must **not** carry a `uuidv7()` default. Only the primary key gets the default.
- Money is `numeric(19,4)` + `char(3)` currency; never float.
- Timestamps are `timestamp with time zone`.
- Soft delete/history follows [Database conventions](database-conventions.md).

Current tables:

| Schema     | Table         | Purpose                                            |
| ---------- | ------------- | -------------------------------------------------- |
| `tenant`   | `tenants`     | Customer/organisation boundary                     |
| `tenant`   | `domains`     | Host → tenant mapping (custom domain or subdomain) |
| `identity` | `users`       | Global person identity + password hash             |
| `identity` | `memberships` | User ↔ tenant with role and status                 |
| `identity` | `sessions`    | Server-side session records for revocation         |

### 3.1 Relational queries first

`relations.ts` defines the graph once; services use `db.query` by default:

```ts
const domain = await db.query.tenantDomains.findFirst({
  where: { host: normalizedHost },
  with: { tenant: true },
})

const user = await db.query.users.findFirst({ where: { email } })
const membership = await db.query.memberships.findFirst({
  where: { userId: user.id, tenantId, status: 'active' },
})
```

Rules:

- Use `db.query.<table>.findFirst/findMany` with `with` for entity + relations.
- Use `select`/`join` only when the query is genuinely complex: aggregates, reporting, CTEs,
  window functions, or a projection that relational queries cannot express.
- Do not manually join tables that already have a relation; add the relation instead.
- Keep relation definitions in `src/relations.ts`; changing them is a schema-graph change.
- Update `db:generate` only for table/column changes; relations do not create SQL.

## 4. Connection

```ts
import { createDatabase } from '@athena/database'

const db = createDatabase(connectionString)
```

- **Local service runtime:** `NITRO_DATABASE_URL` → `runtimeConfig.databaseUrl`.
- **Drizzle CLI/seed:** `DATABASE_URL`.
- **Cloudflare:** `event.req.runtime?.cloudflare?.env.HYPERDRIVE.connectionString` (preferred, via `getBindings(event)`).
- The service `getDatabase(event)` helper prefers Hyperdrive and falls back to Nitro
  `runtimeConfig.databaseUrl` (env `NITRO_DATABASE_URL`).
- Write transactions are short; no network calls inside a transaction.
- `withTenant(db, tenantId, fn)` sets `app.tenant_id` transaction-locally for RLS. RLS policies and
  the service role boundary are the next data-layer increment.

## 5. Commands

```bash
# from the repository root
pnpm db:generate
pnpm db:migrate
pnpm db:doctor
pnpm db:studio
pnpm db:seed
pnpm --filter @athena/database db:mcp
```

Environment:

```bash
# Drizzle CLI and seed
DATABASE_URL=postgres://athena:athena@localhost:5432/athena

# Nitro service runtime (local development)
NITRO_DATABASE_URL=postgres://athena:athena@localhost:5432/athena
```

| Variable             | Used by                              | Notes                                  |
| -------------------- | ------------------------------------ | -------------------------------------- |
| `DATABASE_URL`       | `drizzle-kit`, `seed.ts`             | CLI only; never read by Worker runtime |
| `NITRO_DATABASE_URL` | `tenant-service`, `identity-service` | Mapped to `runtimeConfig.databaseUrl`  |
| `HYPERDRIVE` binding | production Workers                   | Preferred over the URL when present    |
| `ATHENA_ALLOW_SEED`  | `seed.ts`                            | `1` allows seeding a non-local host    |
| `ATHENA_SEED_ADMIN_PASSWORD` | `seed.ts`                    | Overrides the demo admin password      |

### Database roles

| Role              | Attributes                | Connects for                                    |
| ----------------- | ------------------------- | ----------------------------------------------- |
| `athena_migrator` | Schema/table owner (DDL)  | `pnpm db:migrate`, `pnpm db:seed`               |
| `athena_app`      | `NOSUPERUSER NOBYPASSRLS` | Service runtime (`NITRO_DATABASE_URL`, Hyperdrive) |

```sql
create role athena_app login password '<secret>' nosuperuser nobypassrls;
grant usage on schema tenant, identity, notification to athena_app;
grant select, insert, update, delete on all tables in schema tenant, identity, notification to athena_app;
-- Run as the role that applies migrations (neondb_owner on Neon).
alter default privileges in schema tenant, identity, notification
  grant select, insert, update, delete on tables to athena_app;
```

- The full schema list is in the [hosting guide](../../guides/hosting-services.md#41-database-roles). On
  `audit`, grant only `select` and `insert`.
- `pnpm db:doctor` reports whether the connected role is superuser or has `BYPASSRLS`, and whether
  RLS is enabled and forced on each protected table. CI runs it as `athena_app` and asserts that
  `identity.memberships` returns zero rows without tenant context.
- The Neon default role `neondb_owner` has `BYPASSRLS`; RLS is not enforced while the runtime uses
  it. Create `athena_app` on the branch for realistic local testing.
- Because that role would show a member the other schools of the tenant, `withTenant` **refuses** to work for somebody
  limited to some schools while row-level security is off. Tenant administrators and families are not affected.
- `FORCE ROW LEVEL SECURITY` also applies to the table owner (unless it is a superuser or has
  `BYPASSRLS`), so seed and backfill scripts write tenant rows inside `withTenant` (as `seed.ts`
  does).

### Schools inside a tenant

A second, restrictive policy, `school_scope`, hides the rows of other schools (`schema/shared/tenantIsolation.ts`). It can only
take away from what `tenant_isolation` shows.

| Policy | For tables with |
|---|---|
| `schoolScopePolicy(t.institutionId)` | a school (`shared: true` also shows rows that belong to no school) |
| `learnerScopePolicy(t.learnerId)` | a learner, but no school |
| `peopleScopePolicy(t.institutionIds)` | a list of schools: `memberships`, `invitations` |

They read `app.institution_ids`, which `withTenant` sets from `forSchools(db, schools)`. Not set means every school (tenant
administrators, families, jobs); an empty list means none. `acrossSchools(tx, step)` lifts it for one step that has to see
more, such as checking that a guardian has no child in another school. `pnpm db:rls-check` lists tables without the policy.

### Seed safety

- `pnpm db:seed` refuses non-local database hosts unless `ATHENA_ALLOW_SEED=1`.
- An existing admin's password is not reset unless `--reset-admin-password` is passed.
- `ATHENA_SEED_ADMIN_PASSWORD` overrides the demo password; never use the default outside local
  development.

`db:migrate` applies migrations. Drizzle Kit MCP **generates** migration files but does not apply
them; apply through the existing workflow after review.

## 6. Drizzle Kit MCP

`opencode.json` (repository root):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "drizzle": {
        "type": "local",
        "command": ["pnpm", "exec", "drizzle-kit", "mcp"],
        "cwd": "packages/database"
      }
    }
  }
}
```

Why `cwd` is `packages/database`: Drizzle Kit resolves `drizzle.config.ts` from its working
directory. The MCP server must start in the package that owns the schema and config.

After adding/changing it, restart OpenCode and check:

```bash
opencode mcp list
```

Then ask the agent:

> Use the Drizzle MCP server to check migration history. Explain differences; do not apply anything.

> Use the Drizzle MCP server to generate a migration for my schema changes. Show me the SQL first.

## 7. Migration workflow

```mermaid
flowchart LR
  S[Edit schema] --> G[db:generate]
  G --> R[Review SQL + snapshot]
  R --> T[Test on empty + previous schema]
  T --> A[Apply via db:migrate / CI]
  A --> V[Verify constraints + queries]
```

Rules:

- **Expand → backfill → switch → contract.** Never drop a column in the same release that stops
  using it.
- Migrations are immutable once applied; fix forward.
- Review generated SQL; Drizzle Kit is a tool, not a reviewer.
- Use a separate migrator role in production; runtime roles do not own DDL.
- Test migrations from an empty database and from the previous production schema.
- Do not run `drizzle-kit push` against staging/production.

## 8. Current bootstrap state

| Item                                 | Status                                               |
| ------------------------------------ | ---------------------------------------------------- |
| Drizzle v1 RC installed              | ✅                                                   |
| Schema + explicit snake_case columns | ✅                                                   |
| Migration generated                  | ✅ (`packages/database/migrations/...`)              |
| Drizzle Kit MCP configured           | ✅                                                   |
| Seed script                          | ✅ (requires a running Postgres)                     |
| Migration applied to a live database | ⬜ — run `pnpm db:migrate` against the target DB     |
| Database diagnostic                  | ✅ — `pnpm db:doctor` reports missing schemas/tables |
| RLS policies                         | ⬜ — next increment                                  |
| `withTenant` transaction helper      | ✅ — sets `app.tenant_id` transaction-locally        |

## 9. Demo seed

```bash
DATABASE_URL=postgres://athena:athena@localhost:5432/athena \
  pnpm db:seed
```

Creates:

- tenant `Akoma Learning Centre` (`akoma`)
- hosts `localhost`, `127.0.0.1`, `[::1]`, `akoma.localhost`, `admin.akoma.localhost`
- user `admin@akoma.localhost` / `ChangeMe123!`
- membership role `tenant_admin`

Change the password immediately outside local development. Do not run the seed against production.
