# Multi-Tenancy

> **Status:** Accepted · **Owner:** Architecture & Security · **Version:** 2.0
>
> Tenant isolation is the highest-severity invariant in Athena. A cross-tenant read or write is a
> security incident, not a bug. Isolation is enforced in depth and tested continuously.

## 1. Tenant model

```mermaid
flowchart TB
  T[Tenant<br/>contracting organisation] --> I1[Institution<br/>school / college]
  T --> I2[Institution<br/>campus]
  T --> I3[Institution<br/>training centre]
  I1 --> C1[Campus]
  I1 --> C2[Campus]
  I1 --> P1[Programme]
  P1 --> S1[Section / class]
  I2 --> P2[Programme]
  T --> U[Users]
  U --> R[Role assignments<br/>tenant / institution / section]
```

| Level                   | Meaning                                       | Isolation relevance                                        |
| ----------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| **Tenant**              | Contracting customer; top-level data boundary | `tenant_id` on every row; billing and residency unit       |
| **Institution**         | School/college/campus within a tenant         | ABAC scope; users may have different roles per institution |
| **Campus**              | Physical location                             | Filtering, scheduling, operations                          |
| **Programme / section** | Academic delivery unit                        | ReBAC/ABAC scope (teacher-of, guardian-of)                 |

A user may belong to multiple tenants (e.g. a consultant). The **active tenant** is selected at
login and carried in the session; switching tenants issues a new session context and is audited.

## 2. Isolation modes

| Mode               | Description                                         | Default for                | Trade-off                                             |
| ------------------ | --------------------------------------------------- | -------------------------- | ----------------------------------------------------- |
| **Shared**         | Shared Postgres cluster/schema, `tenant_id` + RLS   | Most customers             | Lowest cost; requires rigorous predicates and testing |
| **Schema**         | Dedicated Postgres schema per tenant (same cluster) | Regulated mid-market       | Better blast-radius; more migration overhead          |
| **Dedicated cell** | Separate Workers config, database, R2, queues, keys | Large/enterprise/sovereign | Strongest isolation; highest cost                     |

The application code is identical in all modes. The difference is provisioning and connection
routing, not branching business logic.

```mermaid
flowchart LR
  subgraph Shared
    A[Tenant A] --> RLS[(Shared DB<br/>tenant_id + RLS)]
    B[Tenant B] --> RLS
  end
  subgraph Schema
    C[Tenant C] --> SC[(Dedicated schema)]
    D[Tenant D] --> SC
  end
  subgraph Dedicated
    E[Tenant E] --> DB[(Dedicated DB)]
    E --> R2[(Dedicated R2)]
    E --> Q[(Dedicated queues)]
  end
```

## 3. Database isolation

### 3.1 Physical layout

- A **cell** has one PostgreSQL cluster (primary + replica) per environment.
- Each service owns a **schema** and a **role**: `student_app`, `billing_app`, etc.
- A service role has no access to another service's schema.
- High-volume services (attendance, audit, payments) may get a dedicated cluster within the cell.
- Enterprise tenants may get a dedicated cell with its own cluster.

### 3.2 Runtime roles

| Role                 | Privileges                                                      | Used by                      |
| -------------------- | --------------------------------------------------------------- | ---------------------------- |
| `<service>_app`      | `SELECT/INSERT/UPDATE/DELETE` on its schema; **no** `BYPASSRLS` | Service Worker runtime       |
| `<service>_ro`       | `SELECT` only, RLS enforced                                     | Reporting/search projections |
| `<service>_migrator` | DDL on its schema                                               | CI migration job only        |
| `analytics_ro`       | `SELECT` on approved views, no PII columns                      | Analytics                    |
| `support_ro`         | Time-bound, approved views, audited                             | Break-glass support          |

No human uses the application role. No service uses the migrator role at runtime.

**Implemented today:** a single shared pair of roles — `athena_migrator` (owns schemas, runs DDL)
and `athena_app` (runtime, `NOSUPERUSER NOBYPASSRLS`). Per-service roles are the target. CI creates
both and runs `pnpm db:doctor` as `athena_app`, which reports superuser/BYPASSRLS and the RLS
enabled/forced state of every protected table. The local Neon role `neondb_owner` has `BYPASSRLS`,
so RLS is **not enforced in local development** until the runtime connects as a separate app role.
See [Drizzle & migrations](../data/drizzle-and-migrations.md).

### 3.3 Row-level security

Schools (institutions) of one tenant share its address and are kept apart by a second policy, `school_scope`; see
[Drizzle and migrations](../data/drizzle-and-migrations.md#schools-inside-a-tenant).

Every tenant-scoped table has `tenant_id uuid not null`. RLS is enabled and forced. The implemented
policy (migration `20261220151523_tenant_rls_and_locale`) is:

```sql
alter table notification.mail_settings enable row level security;
alter table notification.mail_settings force row level security;

create policy tenant_isolation on notification.mail_settings
  using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- identity.memberships, identity.sessions, identity.auth_tokens additionally allow the
-- authenticated user's own rows in any tenant:
create policy tenant_isolation on identity.sessions
  using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
         or user_id = nullif(current_setting('app.user_id', true), '')::uuid)
  with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
         or user_id = nullif(current_setting('app.user_id', true), '')::uuid);
```

| Table                         | RLS                       | Why                                                                                                        |
| ----------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `identity.memberships`        | Tenant **or** own user    | Per-tenant role; user context lets a user list/revoke their own memberships                                |
| `identity.sessions`           | Tenant **or** own user    | Password change/reset revokes the user's sessions in **every** tenant                                      |
| `identity.auth_tokens`        | Tenant **or** own user    | Token issuance/consumption is tenant-bound; user context invalidates a user's outstanding tokens           |
| `notification.mail_settings`  | Tenant only               | Tenant SMTP configuration and encrypted password                                                           |
| `identity.users`              | None (global)             | Users are global accounts with per-tenant memberships; one password spans all of a user's tenants         |
| `tenant.tenants`, `tenant.domains` | None (global)        | Read before any tenant context exists (host → tenant resolution)                                           |

`app.user_id` is set by `setUserContext` only after authentication or after a token has proven
ownership of the inbox; it is never taken from request input. Every future tenant-scoped table gets
the tenant-only policy unless a documented reason requires the user clause.

Per request/transaction:

```sql
begin;
select set_config('app.tenant_id', $1, true); -- true = transaction-local
-- queries
commit;
```

**Critical rules:**

1. Every query also includes an explicit `tenant_id = $n` predicate. RLS is defence in depth, not the
   only control.
2. `SET LOCAL` must be inside the same transaction as the queries. Never set it on a pooled session
   and reuse it.
3. Hyperdrive has no per-statement cache toggle: the Hyperdrive configs used by tenant-scoped
   services set **caching disabled**. See [Cloudflare review](cloudflare-platform-review.md) (section 3.4).
4. A missing tenant context makes the policy compare against `NULL`, so queries return **zero rows**
   (and writes fail the `with check`); it never defaults to "all tenants". `withTenant` rejects a
   non-UUID tenant ID before opening the transaction.
5. Foreign IDs return **404**, not 403, to avoid existence leaks.
6. Cross-tenant tests run on every PR with two seeded tenants.

### 3.4 Query helper

```ts
// packages/database/src/client.ts (simplified)
export async function withTenant<T>(
  db: Database,
  tenantId: TenantId,
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    // tenantId is validated as a UUID first
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}
```

Code review rejects raw `db.select()` in a tenant-scoped repository without `withTenant`.

### 3.6 Database-per-tenant on Cloudflare: decision

**Physical database per school is possible, but only as a dedicated cell — not as a dynamic
connection selected by one Worker.**

The constraint is Cloudflare Hyperdrive. A Worker receives Hyperdrive connection strings through
**static bindings declared at deploy time**. A single Worker cannot invent a new database binding
when a school signs up, and the `postgres` driver cannot open arbitrary Postgres TCP connections in
Workers without Hyperdrive. Therefore:

| Model                                    | How it works                                                                                                | Use for                                                        |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Shared schema + RLS** (default)        | One database/cell; every table has `tenant_id`; RLS and explicit predicates                                 | Standard and mid-market schools                                |
| **Dedicated schema**                     | One database, one Postgres schema per tenant; same Worker; migrations fan out                               | Schools needing stronger separation without a separate cluster |
| **Dedicated cell** (database per tenant) | One Worker deployment + one Hyperdrive binding + one database + R2/queue keys per tenant or per small group | Enterprise, sovereign, contractual isolation                   |

A dedicated cell is provisioned as infrastructure: the control plane writes the tenant record, then
a deployment pipeline creates the database, applies migrations, creates the Worker with that
Hyperdrive binding, and maps the tenant host to the cell. The application code is unchanged; only the
binding target differs. A tenant moving to a cell is a migration Workflow (dump, restore, checksum,
cutover), not a row update.

**Decision taken:** implement the shared-schema + RLS path first, because it supports signup and
self-service onboarding without a redeploy per school. Offer the dedicated cell as an enterprise
tier. Do not advertise "one database per school by default" until the cell provisioning pipeline and
migration runbook exist.

**What would change for a truly dynamic database per tenant:** a control database plus an HTTP-based
Postgres driver (for example Neon HTTP) whose connection string is resolved per request. That removes
Hyperdrive from the data path and couples the platform to a provider with an HTTP SQL API, so it is
not the recommended default.

## 4. Tenant context propagation

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gateway
  participant A as App/BFF
  participant S as Service
  participant DB as Postgres

  U->>G: request (session cookie or OAuth token)
  G->>G: resolve tenant from host/token; verify membership
  G->>A: forward + signed tenant context
  A->>S: service binding + x-athena-internal-token (tenant_id in request)
  S->>S: verify internal token, validate tenant, authorize
  S->>DB: BEGIN; set_config('app.tenant_id', ..., true)
  DB-->>S: rows only for tenant
```

- Tenant is never taken from a request body, query string or client header.
- A platform operator acting on a tenant uses a **scoped support token** with explicit tenant,
  reason, ticket and expiry; every action is audited.
- Background jobs and Queue consumers carry `tenant_id` in the message and set it per transaction.
- Workflows store the tenant in state and re-verify on every step.

### 4.1 Domain-scoped sessions (implemented pattern)

Each tenant is reached through its own host: a custom domain (`akoma.example.com`), a platform
subdomain (`akoma.athena.app`), or a local dev host (`akoma.localhost:3000`). The host is the
**tenant selector**, not a client-supplied tenant ID.

```mermaid
sequenceDiagram
  participant B as Browser
  participant M as Nuxt tenant middleware
  participant T as tenant-service
  participant A as Auth API
  participant I as identity-service
  participant P as Postgres

  B->>M: GET https://akoma.example.com/...
  M->>T: resolve host=akoma.example.com
  T-->>M: tenant { id, slug, name }
  M->>M: set event.context.tenant
  M->>M: read host-only session cookie
  alt session tenant ≠ resolved tenant
    M->>M: clear session
  end
  B->>A: POST /api/auth/login
  A->>T: resolve host (again, authoritative)
  A->>I: email + password + tenant_id
  I->>P: user + active membership
  I-->>A: session_id + expiry
  A->>B: encrypted host-only cookie
```

Implementation rules:

1. **Host normalization.** Lowercase, strip the port and trailing dot. `akoma.example.com:443` becomes
   `akoma.example.com`.
2. **Lookup.** `tenant-service` maps the host to `tenant.domains.host`. Local dev additionally maps
   `<slug>.localhost` to tenant slug `<slug>`.
3. **Cookie scope.** `nuxt-auth-utils` writes an encrypted cookie with **no `Domain` attribute**. The
   browser therefore sends it only to the exact host that issued it:
   - `akoma.example.com` and `beta.example.com` have separate sessions.
   - `admin.akoma.example.com` is a separate surface and has a separate session.
   - Never set `Domain=.example.com`; that would leak one tenant's session to every tenant.
4. **Session payload.** `user`, `tenant` (`id`, `slug`, `name`, `host`), `sessionId`, `loggedInAt`,
   `expiresAt`. The session ID maps to an `identity.sessions` row for revocation.
5. **Tenant match check.** On every routed request, the middleware compares
   `session.user.tenantId` with the host-resolved tenant. A mismatch clears the cookie and forces a
   fresh login. A copied cookie cannot cross hosts anyway, but this is defence in depth.
6. **Login.** The BFF resolves the tenant, calls `identity-service` with `tenant_id`, and only sets a
   session when the user has an **active membership** in that tenant.
7. **No cross-tenant switch by URL.** Switching tenants means visiting the other host and
   authenticating there. A future “switch institution” flow issues a new session explicitly; it
   never reuses the current cookie.
8. **Local development.** Seed `localhost`, `akoma.localhost` and `admin.akoma.localhost`. Use
   `http://akoma.localhost:3000`; no `/etc/hosts` entry is normally required for `*.localhost`.
9. **Custom domains.** Cloudflare for SaaS issues TLS; the host must be verified and present in
   `tenant.domains` before it can resolve a tenant.
10. **Enterprise admin surface.** A separate `admin.` host can use a separate session cookie policy
    and role check, following the `hostel-saas` pattern of deriving a “surface” from the host.

> Reference pattern: `hostel-saas` derives an `admin`/`public` surface from the request host, uses
> different session names/passwords per surface, and clears sessions that do not match the surface.
> Athena generalizes the same idea: **host → tenant + surface**, and host-only cookies isolate every
> tenant domain.

## 5. Per-tenant encryption

| Layer             | Mechanism                                                                            |
| ----------------- | ------------------------------------------------------------------------------------ |
| Transport         | TLS 1.3 at edge; service bindings + internal token ([ADR-0013](../../adr/0013-internal-service-authentication.md)) |
| Database at rest  | Provider encryption (AES-256)                                                        |
| Sensitive columns | Application-level envelope encryption (AES-256-GCM)                                  |
| Keys              | Per-tenant DEK, wrapped by a master key in Secrets Store; rotation supported         |
| Search            | Encrypted fields are not indexed in plaintext; use blind indexes for exact match     |
| R2                | Server-side encryption + per-tenant prefix + presigned URLs; optional per-tenant key |
| Backups           | Encrypted; restore access restricted and audited                                     |

High-sensitivity fields: medical notes, support plans, national IDs, bank details, safeguarding
notes, disciplinary records. These are encrypted at the application layer and excluded from
broad searches/exports.

> Cloudflare does not provide a general-purpose KMS/HSM. The master key lives in Secrets Store with
> strict access; regulated tenants may require an external KMS/HSM, which is a documented
> exception. Key custody is reviewed annually.

## 6. Tenant provisioning

```mermaid
flowchart LR
  A[Contract signed] --> B[Create tenant record]
  B --> C[Assign cell & region]
  C --> D[Provision DB schema/roles]
  D --> E[Seed roles, permissions, academic defaults]
  E --> F[Create R2 prefix + keys]
  F --> G[Configure custom domain + TLS]
  G --> H[Invite tenant admin]
  H --> I[Send welcome pack]
  I --> J[Active]
  D -. fail .-> X[Compensate / retry]
```

- Runs as a **Workflow**, idempotent, visible status.
- Target ≤ 10 minutes; enterprise dedicated cells may take longer and are scheduled.
- Provisioning never copies data from another tenant. Templates are code/config, not rows.
- The first admin invitation is single-use, expiring, and requires MFA enrollment.
- A tenant cannot be marked active until smoke tests pass (login, create institution, create learner).

## 7. Tenant lifecycle

| State         | Behaviour                                                                          |
| ------------- | ---------------------------------------------------------------------------------- |
| `trial`       | Full or limited features; watermark; expiry workflow                               |
| `active`      | Normal                                                                             |
| `past_due`    | Grace period; read-only after threshold; admin notified                            |
| `suspended`   | Login blocked except billing/admin; data retained; APIs return 402/403 with reason |
| `offboarding` | Export available; writes disabled; retention clock starts                          |
| `deleted`     | Data purged per policy; deletion certificate issued                                |

Rules:

- Suspension never deletes data.
- Offboarding provides a complete export (CSV/JSON + documents) and a manifest with checksums.
- Deletion is a Workflow with legal-hold checks, dual approval, audit, and a certificate.
- Backups expire per policy; deletion from backups is documented and bounded.
- A deleted tenant's identifiers are tombstoned to prevent accidental reuse.

## 8. Noisy-neighbour and quotas

| Resource            | Default quota                              | Enforcement                 |
| ------------------- | ------------------------------------------ | --------------------------- |
| API requests        | Per plan (e.g. 60 rpm/user, 5k rpm/tenant) | Gateway + DO token bucket   |
| Burst               | 3× sustained for 60 s                      | DO                          |
| Concurrent exports  | 2 per tenant                               | Workflow/queue admission    |
| File storage        | Per plan                                   | Document service + R2 usage |
| Notification volume | Per plan                                   | Notification service        |
| Bulk jobs           | Queue position + fair scheduling           | Per-tenant concurrency      |
| AI tokens           | Per plan                                   | AI Gateway                  |

- Quotas are **server-side** and visible to tenant admins.
- A tenant exceeding quota gets `429` with `Retry-After` and a machine-readable reason.
- Fairness: queue consumers process batches per tenant round-robin where feasible; one tenant's
  100k notification job cannot starve another's password reset.
- Heavy tenants are candidates for a dedicated cell.

## 9. Custom domains and branding

- Cloudflare for SaaS (Custom Hostnames) issues and renews TLS for `school.example.com`.
- Domain verification via DNS TXT or HTTP token; no domain is trusted until verified.
- Host → tenant mapping: only **verified** domains of tenants in `trial`, `active` or `past_due`
  resolve; the `<slug>.localhost` shortcut exists only in development. The portal caches host →
  tenant for **60 s per isolate**, so a suspension or domain removal takes effect within 60 s. KV
  caching with DO invalidation on change is the target.
- Branding (logo, colours, email sender) is tenant configuration, validated and size-limited.
- Cookies are scoped to the custom domain; no cross-tenant cookie leakage.
- Apex-domain and wildcard support is explicit; unknown hosts return a neutral 404, not another
  tenant's login.

## 10. Data residency

- Each tenant is assigned a **cell** in a region (e.g. `eu-west`, `us-east`, `af-south`).
- Postgres, backups, R2 buckets, queues and logs for that tenant stay in-region.
- Cloudflare Workers execute globally, but data access is pinned to the cell's database; where
  contractually required, Cloudflare Regional Services/Data Localization restricts execution and
  TLS termination to the region.
- Cross-region replication is opt-in and documented per tenant (e.g. DR replica).
- Sub-processors are listed per region; a change triggers customer notice.

## 11. Support access and impersonation

- No standing access to tenant data. Support uses a **break-glass** flow:
  ticket ID + tenant approval (or emergency approval) + MFA + time-bound role.
- Impersonation is read-only by default; write actions require a second approver.
- A persistent banner shows impersonation; the tenant admin can revoke it.
- Every action is audited with the operator identity, tenant, reason and ticket.
- Session recordings/audit exports are retained per policy.

## 12. Cross-tenant test suite

Every service CI runs:

1. Seed tenants A and B with similar records.
2. Authenticate as A; attempt to read/update/delete B's records by ID.
3. Assert 404/empty, never data.
4. Attempt list queries with forged `tenant_id` params/headers; assert ignored.
5. Attempt Queue/Workflow messages with a mismatched tenant; assert rejection + security event.
6. Attempt R2 signed URL from A for B's object; assert denial.
7. Attempt search query; assert no B results.
8. Attempt cache poisoning with a guessed key; assert tenant-scoped keys.

A failure blocks merge. The suite is also run against staging nightly with production-like data
shapes (synthetic).

## 13. Tenant isolation checklist (PR)

- [ ] New table has `tenant_id`, index leading with `tenant_id`, RLS enabled/forced.
- [ ] All queries use `withTenant` or an explicit tenant predicate.
- [ ] IDs from other tenants return 404.
- [ ] Cache keys include tenant and a version.
- [ ] R2 keys include tenant prefix; signed URL checks ownership.
- [ ] Queue/Workflow payload carries and verifies tenant.
- [ ] Search/vector metadata filters by tenant.
- [ ] Rate limits are per tenant.
- [ ] Audit event records tenant and actor.
- [ ] Cross-tenant tests added.
