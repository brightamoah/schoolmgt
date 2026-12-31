# Hosting & Deployment

> **Status:** Accepted · **Owner:** Platform Engineering · **Updated:** 2026-12-25
>
> How to run each service locally, apply the database schema, and host the system on
> Cloudflare Workers with a Neon database. For production, start at section 6. To update a
> live system by hand or automatically, see section 8.

## 1. What runs where

| Unit                     | Local port | Public? | Needed in production today?                                       |
| ------------------------ | ---------- | ------- | ----------------------------------------------------------------- |
| `apps/portal`            | 3000       | Yes     | **Yes** — the website and its API                                 |
| `services/tenant`        | 3002       | No      | **Yes** — finds the school from the web address                   |
| `services/identity`      | 3003       | No      | **Yes** — sign-in, sessions, people, invitations                  |
| `services/academic`      | 3008       | No      | **Yes** — academics, learners, attendance, assessment, dashboard  |
| `services/notification`  | 3006       | No      | **Yes** — sends email                                             |
| `services/translation`   | 3007       | No      | No — only `pnpm i18n:sync` uses it, on a developer's PC           |
| `services/gateway`       | 3001       | Yes     | No — only answers health checks until there is a public API       |
| `services/authorization` | 3004       | No      | No — only answers health checks                                   |
| `services/audit`         | 3005       | No      | No — only answers health checks                                   |
| `packages/database`      | —          | —       | Command line only: schema, migrations, seed                       |

So production is **five Workers and one PostgreSQL 18 database**. The portal is the only one with a
public address. It reaches the others through Cloudflare **service bindings**; every `/internal/**`
route also requires `x-athena-internal-token`
([ADR-0013](../adr/0013-internal-service-authentication.md)).

## 2. Prerequisites

- A **domain on Cloudflare** (its DNS is managed there), for example `athena.example`.
- **Cloudflare Workers Paid plan** for production. The Free plan is fine for trying things out:
  - It allows 10 ms of CPU time per request
    ([limits](https://developers.cloudflare.com/workers/platform/limits/)). Password hashing is therefore
    set to 10,000 rounds for now, in `packages/platform/src/password.ts`. The full 100,000 rounds take about
    32 ms.
  - Other requests, such as building a full page, may still go over. People then see **Error 1102**, and
    the Worker's errors in the dashboard show **Exceeded CPU limit**.
  - It also stops at 100,000 requests and 100,000 Hyperdrive database queries a day.
- **PostgreSQL 18** (the schema uses `uuidv7()`). Neon works.
- An **SMTP account** on port 465 or 587 whose sender domain has SPF and DKIM set up.
- Node 22+, pnpm, and Wrangler signed in: `pnpm exec wrangler login`.
- A password manager for the secrets created below.

## 3. Environment matrix

| Variable                         | Local                   | Production                                               |
| -------------------------------- | ----------------------- | -------------------------------------------------------- |
| `NUXT_APP_SECRET`                | `apps/portal/.env`      | Worker secret, 32+; `nuxt-auth-utils` derives the session cookie key from it |
| `NUXT_INTERNAL_SERVICE_TOKEN`    | `apps/portal/.env`      | Worker secret, 32+; same value as services' token in that environment |
| `NITRO_INTERNAL_SERVICE_TOKEN`   | every service `.env`    | Worker secret on every service, 32+; one value per environment |
| `AUTH_RATE_LIMITER`              | in-memory fallback (dev only) | Workers Rate Limiting binding in `apps/portal/wrangler.jsonc` (10 req / 60 s); missing outside dev → 503 |
| `NUXT_TENANT_SERVICE_URL`        | `http://localhost:3002` | Build placeholder; runtime uses `TENANT` binding         |
| `NUXT_IDENTITY_SERVICE_URL`      | `http://localhost:3003` | Build placeholder; runtime uses `IDENTITY` binding       |
| `NUXT_ACADEMIC_SERVICE_URL`      | `http://localhost:3008` | Build placeholder; runtime uses `ACADEMIC` binding       |
| `NUXT_NOTIFICATION_SERVICE_URL`  | `http://localhost:3006` | Build placeholder; runtime uses `NOTIFICATION` binding   |
| `NITRO_NOTIFICATION_SERVICE_URL` | `http://localhost:3006` | Identity runtime; production uses `NOTIFICATION` binding |
| `NUXT_TRANSLATION_SERVICE_URL`   | `http://localhost:3007` | Build placeholder; runtime uses `TRANSLATION` binding |
| `NITRO_DEEPL_API_KEY`            | translation `.env`      | Worker secret                                    |
| `NITRO_DEEPL_API_URL`            | translation `.env`      | Optional; derived from the key (`:fx` → Free)    |
| `NITRO_TWO_FACTOR_ENCRYPTION_KEY` | identity `.env`       | Worker secret, 32+ characters; keep a safe copy and never change it |
| `NITRO_MAIL_ENCRYPTION_KEY`      | notification `.env`     | Worker secret, 32+ characters; HKDF master for AES-256-GCM |
| `NITRO_MAIL_ENCRYPTION_KEY_VERSION` | notification `.env` (default 1) | Worker var; version of the current master key |
| `NITRO_MAIL_ENCRYPTION_PREVIOUS_KEYS` | —                  | Worker secret during rotation: `"<version>:<key>,…"`     |
| `NITRO_DEFAULT_SMTP_*`           | notification `.env`     | Worker secrets/vars for fallback SMTP; public hostname, port 465 or 587 only |
| `NITRO_DATABASE_URL`             | service `.env`          | Optional where `HYPERDRIVE` is bound, **except notification**, which refuses to start without it |
| `DATABASE_URL`                   | CLI only                | CLI only (not on Workers)                                |
| `HYPERDRIVE`                     | —                       | Wrangler binding (caching disabled)                      |
| `ATHENA_ALLOW_SEED`, `ATHENA_SEED_ADMIN_PASSWORD` | CLI only | Never set in production (see section 4.2)     |

All runtime secrets are **validated when the server starts** (fail closed) and are **never required
at build time**; CI builds and `wrangler deploy --dry-run` run without them. `workers_dev: false` and
`preview_urls: false` are set on every internal service.

## 4. Local run

```bash
pnpm install

# 1. Database URL used by the CLI (direct connection)
export DATABASE_URL='postgres://athena:athena@localhost:5432/athena'

# 2. Service runtime URLs
# services/tenant, identity, academic and notification: .env
NITRO_DATABASE_URL=$DATABASE_URL
# every service .env (same value) and apps/portal/.env as NUXT_INTERNAL_SERVICE_TOKEN
NITRO_INTERNAL_SERVICE_TOKEN=<32+ character secret>
# services/identity/.env
NITRO_NOTIFICATION_SERVICE_URL=http://localhost:3006
NITRO_TWO_FACTOR_ENCRYPTION_KEY=<32+ character secret, kept for good>
# services/notification/.env
NITRO_MAIL_ENCRYPTION_KEY=<32+ character secret>
NITRO_DEFAULT_SMTP_HOST=<fallback SMTP host>
NITRO_DEFAULT_SMTP_PORT=587
NITRO_DEFAULT_SMTP_USER=<fallback SMTP user>
NITRO_DEFAULT_SMTP_PASSWORD=<fallback SMTP password>
NITRO_DEFAULT_MAIL_FROM_EMAIL=<fallback From address>

# services/translation/.env
NITRO_DEEPL_API_KEY=<DeepL API key>

# 3. Portal env
cp apps/portal/.env.example apps/portal/.env
# set NUXT_APP_SECRET, NUXT_INTERNAL_SERVICE_TOKEN,
# NUXT_TENANT_SERVICE_URL, NUXT_IDENTITY_SERVICE_URL, NUXT_ACADEMIC_SERVICE_URL,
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
| Owner: `neondb_owner` on Neon, `athena_migrator` in CI | Owns schemas/tables; DDL | `pnpm db:migrate`, `pnpm db:seed` (CLI only) |
| `athena_app`      | `NOSUPERUSER NOBYPASSRLS`    | Runtime (`NITRO_DATABASE_URL` / Hyperdrive)    |

Run this **after** the migrations, signed in as the role that ran them (on Neon, `neondb_owner`, which the
SQL editor uses by default):

```sql
create role athena_app login password '<secret>' nosuperuser nobypassrls;
grant usage on schema tenant, identity, notification, academic, student, attendance, assessment, billing, admissions, scheduling, communication to athena_app;
grant select, insert, update, delete on all tables in schema
  tenant, identity, notification, academic, student, attendance, assessment, billing, admissions, scheduling, communication to athena_app;
-- The owner console's own tables. Its log can be read and added to, never changed.
grant usage on schema platform to athena_app;
grant select, insert, update, delete on all tables in schema platform to athena_app;
revoke update, delete on platform.events from athena_app;
revoke update, delete on academic.applied_changes from athena_app;
-- The audit log can be read and added to, never changed.
grant usage on schema audit to athena_app;
grant select, insert on all tables in schema audit to athena_app;
-- Tables that the current role creates later get the same access.
alter default privileges in schema
  tenant, identity, notification, academic, student, attendance, assessment, billing, admissions, scheduling, communication
  grant select, insert, update, delete on tables to athena_app;
alter default privileges in schema audit grant select, insert on tables to athena_app;
```

> **Neon:** the default `neondb_owner` role has `BYPASSRLS`. While services connect as
> `neondb_owner`, RLS is **not enforced** and `pnpm db:doctor` reports it. Create `athena_app` on
> the Neon branch and point `NITRO_DATABASE_URL` (and Hyperdrive) at it. Members limited to some schools of a tenant
> cannot work at all until you do: the services refuse them instead of showing other schools.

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

## 6. Host it: prepare the database and configuration

Do sections 6 and 7 once for **staging** and test it with the
[end-to-end testing guide](../testing/end-to-end-testing.md), then repeat for **production** with a
separate database, separate secrets and `staging` replaced by `production`. The examples use
production, the domain `athena.example` and a first school at `akoma.athena.example`.

Commands are for Git Bash, from the repository root.

### 6.1 Create the database

1. In Neon, create a **new project** for production (PostgreSQL 18), in a region close to your users.
   Do not reuse the development database.
2. Copy the **direct** connection string of the owner role: turn *Connection pooling* off, so the host
   has no `-pooler`. Apply the migrations:

   ```bash
   export DATABASE_URL='postgres://neondb_owner:PASSWORD@DIRECT_HOST/athena?sslmode=require'
   ```

   ```bash
   pnpm db:migrate
   ```

3. In the Neon SQL editor, create the restricted runtime role and its grants (section 4.1).

**Do not run `pnpm db:seed` in production.** It creates the demo school and a known password.

### 6.2 Create the first school

The first school can be created with SQL, before anything is online. Every other school is created in the
owner console (7.8), and so can this one if you prefer. Run this in the Neon SQL editor, with the five values at the top changed.

```sql
do $$
declare
  v_slug text := 'akoma';
  v_school text := 'Akoma Learning Centre';
  v_host text := 'akoma.athena.example';        -- lowercase, no https://
  v_admin_email text := 'head@school.example';  -- lowercase, a real inbox
  v_admin_name text := 'School Administrator';
  v_tenant uuid := uuidv7();
  v_user uuid;
begin
  perform set_config('app.tenant_id', v_tenant::text, true);

  insert into tenant.tenants (id, slug, name, status, timezone, default_locale)
    values (v_tenant, v_slug, v_school, 'active', 'Africa/Accra', 'en');
  insert into tenant.domains (tenant_id, host, is_primary, verified_at)
    values (v_tenant, v_host, true, now());

  select id into v_user from identity.users where email = v_admin_email;
  if v_user is null then
    insert into identity.users (email, password_hash, name, status, email_verified_at)
      values (v_admin_email, '!', v_admin_name, 'active', now())
      returning id into v_user;
  end if;

  insert into identity.memberships (tenant_id, user_id, role, status)
    values (v_tenant, v_user, 'tenant_admin', 'active');
end $$;
```

No password is set: `'!'` can never match one. After the site is live, the administrator chooses a
password with **Forgot password**, which also proves that email works. Self sign-up is off for the new
school unless its administrator turns it on.

**Make yourself the owner of the system.** Schools are created and approved in the **owner console**, which has
its own address and its own accounts. School accounts do not work there. If you were a system owner before the
console existed, the migration has already moved you, and you can skip this. Otherwise run it once, as the
database owner, with a real inbox:

```sql
begin;
select set_config('app.console', 'on', true);
insert into platform.operators (email, name, role)
values ('you@school.example', 'Your Name', 'owner')   -- lowercase email
on conflict (email) do nothing
returning id, email, role;
commit;
```

No password is set. You choose one through an emailed link (7.5). Everyone else is added on the console's
**Team** page. To start over after losing both the phone and the recovery codes, delete your row (with the same
`set_config` line) and add it again.

### 6.3 Check isolation

```bash
export DATABASE_URL='postgres://athena_app:PASSWORD@DIRECT_HOST/athena?sslmode=require'
```

```bash
pnpm db:rls-check
```

Every line must say `PASS`. Do not go live otherwise.

### 6.4 Create the Hyperdrive connection

Hyperdrive pools database connections for the Workers. Use the **`athena_app`** role and the
**direct** Neon host ([Neon's guide](https://neon.com/docs/guides/cloudflare-hyperdrive)). Caching must
be off, because a cached answer could be out of date or belong to another school's request:

**In the dashboard:** open **Hyperdrive** → **Create Configuration**, name it `athena-production`, enter
the `athena_app` connection string and select **Create**. Then turn caching off with this command, which
is the way Cloudflare documents it. Check that the answer shows caching as disabled:

```bash
pnpm exec wrangler hyperdrive update HYPERDRIVE_ID --caching-disabled
```

**Or in the terminal**, in one step (`DATABASE_URL` still holds the `athena_app` URL from 6.3):

```bash
pnpm exec wrangler hyperdrive create athena-production --caching-disabled --connection-string="$DATABASE_URL"
```

Copy the configuration's id. All four services share it.

### 6.4a Create the file bucket

School logos and learner photos live in one **private** R2 bucket. Its name is already in the `wrangler.jsonc` of
the tenant, academic and notification services, so use exactly this name.

**In the dashboard:** open **Storage & databases** → **R2** → **Overview**, turn R2 on if asked, and create a
bucket named `athena-files-production`. **Or in the terminal:**

```bash
pnpm exec wrangler r2 bucket create athena-files-production
```

Use `athena-files-staging` for staging. **Never turn on the public development URL or connect a custom
domain to these buckets.** Files are only served through the portal, which checks access. In the
dashboard, open the bucket → **Settings**: **Public Development URL** must be off and no custom domain
listed. Or check it in the terminal:

```bash
pnpm exec wrangler r2 bucket dev-url get athena-files-production
```

### 6.4b Drafts of unfinished forms (KV)

Nothing to create. The portal's `wrangler.jsonc` has a `DRAFTS` KV namespace without an id, and the first
deploy creates one for each environment (Wrangler 4.45 or later). The API token in section 8 needs
**Workers KV Storage: Edit**; the **Edit Cloudflare Workers** template includes it. The free plan allows 1,000
writes a day, and a draft is written each time someone pauses while filling in a form. When the limit is
reached, forms still work and still save; only the draft stays in the browser tab.

Local development needs no Cloudflare account: logos go to
`services/tenant/.wrangler/state` and photos to `services/academic/.wrangler/state`; drafts are
in `apps/portal/.data/drafts`.

### 6.4c The mail queue

Emails to families and staff wait in a Cloudflare Queue, so a slow or broken mail server delays them instead of
losing them. Create the queue once for each environment, **before** deploying:

```bash
pnpm exec wrangler queues create athena-mail-staging
```

```bash
pnpm exec wrangler queues create athena-mail-production
```

GitHub Actions creates it by itself when its token has **Queues: Edit** (8.1). The rest comes with the deployment:

| What | Name | Purpose |
|---|---|---|
| Queue for failed messages | `athena-mail-failed-<environment>` | Messages that could not be handled at all. Created automatically |
| Workflow | `athena-announcement-emails-<environment>` | Emails an announcement to every guardian, in steps |
| Schedule | every 3 hours, in `athena-notification-<environment>` | Picks up emails the queue lost and deletes those older than 30 days |

The Free plan allows 10,000 queue operations a day. One message carries up to 10 emails and uses about 3
operations. When the limit is reached, emails are sent directly and the schedule tries the rest again. To look
inside, open **Queues** or **Workflows** in the dashboard; schools see their own emails under
**Settings › Email › Sent emails**.

### 6.5 Fill in the Worker settings

The five `wrangler.jsonc` files already contain `staging` and `production` blocks under `env`, with
Worker names, bindings and rate limits. Replace the placeholders:

| File | Replace | With |
| --- | --- | --- |
| `services/tenant`, `identity`, `academic`, `notification` | `REPLACE_WITH_STAGING_HYPERDRIVE_ID` | The staging id from 6.4 |
| Same four files | `REPLACE_WITH_PRODUCTION_HYPERDRIVE_ID` | The production id from 6.4 |
| `services/identity` | `NITRO_SCHOOL_HOST_SUFFIX`, when the domain changes | What follows a school's short name, such as `.athena.example` |
| `apps/portal` | `kayanest.app` addresses (temporary), when the system has its own domain | That domain, in `pattern`, `zone_name` and `NUXT_PUBLIC_I18N_BASE_URL` |

- **Schools are never listed in these files.** The route covers every subdomain, and each school's address is a
  row in `tenant.domains` (6.2, 7.8). Links use the address the visitor is on.
- **`NUXT_PUBLIC_I18N_BASE_URL` is the system's own address.** It shows Athena without a school, and "Sign in"
  there asks for the school's short name. Do not give this address to a school in `tenant.domains`: the school
  would take it over.
- **`NUXT_CONSOLE_URL` is the owner console's address** (`https://console-athena-staging.kayanest.app`). No school can use
  it, and `console` cannot be a school's short name. Without this setting there is no console.
- **Links that open a school from the system's address:** `?tid=` followed by the school's ID, short name or
  address, such as `https://athena.example/?tid=akoma`. The page stays the same: `/auth/login?tid=akoma` opens
  that school's sign-in page.
- Hyperdrive ids are not secrets, so they can be committed. Passwords never go in these files.
- **Current addresses:** staging is `athena-staging.kayanest.app` and production `athena-prod.kayanest.app`.
  These are the system's own; schools put their name in front: `akoma-athena-staging.kayanest.app`. The
  routes match only these, because the domain has other sites. Never use `*.kayanest.app`.
- With the system's own domain, staging schools use addresses ending in `-staging`, such as `akoma-staging.athena.example`. They
  stay one level deep, so the free certificate covers them. Use that address in 6.2 for staging.
- The production route covers **every** other subdomain. If some serve something else, list the school
  hosts one by one instead.
- Bindings and `vars` are not inherited by environments
  ([Wrangler docs](https://developers.cloudflare.com/workers/wrangler/configuration/)). When you add
  one, add it to both blocks.

### 6.6 Create the secrets

Generate a value with this command. Run it **three times**: session secret, internal token, mail key.

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

In each folder create a file named `.env.production-secrets.json`. Git ignores it (`.env.*`). JSON is
used because `$` characters in passwords are changed in the other format.

| Folder | Contents |
| --- | --- |
| `apps/portal` | `NUXT_APP_SECRET`, `NUXT_INTERNAL_SERVICE_TOKEN` |
| `services/tenant`, `services/academic` | `NITRO_INTERNAL_SERVICE_TOKEN` |
| `services/identity` | `NITRO_INTERNAL_SERVICE_TOKEN`, `NITRO_TWO_FACTOR_ENCRYPTION_KEY` (keep a safe copy: losing it locks out everyone with two-step sign-in) |
| `services/notification` | `NITRO_INTERNAL_SERVICE_TOKEN`, `NITRO_DATABASE_URL` (the `athena_app` URL), `NITRO_MAIL_ENCRYPTION_KEY`, `NITRO_DEFAULT_SMTP_HOST`, `NITRO_DEFAULT_SMTP_PORT`, `NITRO_DEFAULT_SMTP_USER`, `NITRO_DEFAULT_SMTP_PASSWORD`, `NITRO_DEFAULT_MAIL_FROM_NAME`, `NITRO_DEFAULT_MAIL_FROM_EMAIL` |

```json
{
  "NITRO_INTERNAL_SERVICE_TOKEN": "the same token in all five files"
}
```

- Mind the prefix: the four services read `NITRO_INTERNAL_SERVICE_TOKEN`, and only the portal reads
  `NUXT_INTERNAL_SERVICE_TOKEN`. With the wrong one, the deployment fails with "… is required".
- The internal token must be **identical** everywhere. All values are strings, including the port.
- Keep the mail key safe. Without it, SMTP passwords saved by schools cannot be decrypted.
- Store the values in your password manager and delete the files after the first deployment.
- `.env.staging-secrets.json` holds staging's own values. Never reuse production secrets there.

### 6.7 Optional: ask visitors to prove they are human

Cloudflare Turnstile protects sign-up, forgotten passwords and online applications. It stays off until both
keys are set; with only one, the portal writes "The human check is OFF" to its log and works without it.

1. In the Cloudflare dashboard open **Turnstile**, add a widget and enter the base domain, such as
   `kayanest.app`. It covers every school below it.
2. Put the site key in `NUXT_PUBLIC_TURNSTILE_SITE_KEY` under `vars` in `apps/portal/wrangler.jsonc`. It is
   public, so it can be committed. Staging already has one; give production its own widget.
3. In the dashboard open the portal's Worker (`athena-portal-staging`), then **Settings → Variables and
   Secrets → Add**. Choose **Secret**, name it `NUXT_TURNSTILE_SECRET_KEY` and paste the secret key. Never put
   it in a file that is committed.
4. After the next deploy, send a password reset on a school's address. In the dashboard the widget's
   analytics should show one solved check. If the form answers "We could not confirm that you are a
   person", the address is missing from the widget or the secret belongs to another widget.

On your own computer, use Cloudflare's test keys from `apps/portal/.env.example`, not the real ones.

Nothing needs setting up for the other protections: the content security policy, HSTS (production only) and
the `DRAFT_RATE_LIMITER` binding are part of the code and `apps/portal/wrangler.jsonc`.

### 6.8 Put Cloudflare Access in front of the owner console

The console already needs its own account, a password and an authenticator code. Access adds a check by
Cloudflare before anyone even sees the sign-in page. Do this after the console opens online (7.4), first for staging
and then for production. Cloudflare's names for menus change sometimes; these are from December 2026.

**Once per Cloudflare account**

1. In the Cloudflare dashboard select **Zero Trust**. Choose a team name, such as `athena-team`, and the **Free** plan.
   It covers 50 people. Cloudflare asks for a payment method there too, but does not charge it.
2. Open **Zero Trust → Integrations → Identity providers → Add new identity provider** and choose
   **One-time PIN**. People then prove who they are with a code sent to their email. New accounts do not have this
   turned on, and without it your team needs Cloudflare accounts.

**For each console address**

3. Open **Zero Trust → Access controls → Applications → Create new application → Self-hosted and private → Add
   public hostname**. Enter the console's address: `console-athena-staging` on `kayanest.app`. Leave the path empty, so
   every page is covered. **Never enter `*`**: that would lock every school out.
4. Create a policy for it: action **Allow**, rule **Include**, selector **Emails**, and your own email address. Everyone
   not listed is refused.
5. Choose **One-time PIN** as the login method and a **Session Duration** of 24 hours or less, then **Create**.
6. Open the console in a private window. Cloudflare's page should ask for your email first. An address that is not
   allowed also reads "A code has been emailed to you", but gets no email.

**Make the portal check it too**

Without this, only Cloudflare's settings stand in the way. With it, the portal refuses every request that did not come
through Access, even if someone removes the application by mistake.

7. Copy the **Application Audience (AUD) Tag**: **Access controls → Applications → Edit → Additional settings**. The team
   name is under **Zero Trust → Settings**.
8. Add both to `vars` of that environment in `apps/portal/wrangler.jsonc`, and deploy. Neither is a secret:

   ```jsonc
   "NUXT_CLOUDFLARE_ACCESS_TEAM": "athena-team",
   "NUXT_CLOUDFLARE_ACCESS_AUDIENCE": "the AUD tag"
   ```

   Set both or neither: with only one, the console stays closed. Staging and production have different AUD tags.

**Give a colleague access:** add their email to the policy in step 4, **then** add them in the console under
**Team → Add person**. They need both. A **member** handles schools and requests; an **owner** also manages the team
and sees the activity log.
**Take it away:** remove them under **Team**, which signs them out at once, then from the policy.

**Locked out?** Remove the two settings from step 8 and deploy. The console's own sign-in still protects it.

## 7. Host it: the first deployment

The first deployment is done by hand, once per environment. Cloudflare needs the Workers to exist before
they can be connected to each other, to a domain or to Git. Afterwards, use section 8 for every update.

**Where each step happens**

| Step | Where |
| --- | --- |
| Database connection, file bucket (6.4, 6.4a) | Dashboard, plus one command to turn caching off |
| First upload with secrets (7.2) | Terminal, five commands |
| Checking, domain, HTTPS (7.3, 7.4) | Dashboard |
| Later changes to a secret (7.6) | Dashboard |
| Updates (8) | GitHub, or the Cloudflare dashboard |

### 7.1 Test and build

Stop `pnpm dev` first: the build needs the memory.

```bash
pnpm i18n:check
```

```bash
pnpm test
```

```bash
pnpm build
```

### 7.2 Upload the five Workers, in this order

A service must exist before another one can use it, so notification comes before identity and the portal
comes last. Each Worker refuses to start without its secrets, so they are uploaded with the code:

```bash
pnpm --filter @athena/tenant-service exec wrangler deploy --env production --secrets-file .env.production-secrets.json
```

```bash
pnpm --filter @athena/notification-service exec wrangler deploy --env production --secrets-file .env.production-secrets.json
```

```bash
pnpm --filter @athena/academic-service exec wrangler deploy --env production --secrets-file .env.production-secrets.json
```

```bash
pnpm --filter @athena/identity-service exec wrangler deploy --env production --secrets-file .env.production-secrets.json
```

```bash
pnpm --filter @athena/portal exec wrangler deploy --env production --secrets-file .env.production-secrets.json
```

- To check a configuration without uploading anything, add `--dry-run`.
- "Queue … does not exist" means that 6.4c was skipped.
- **Never deploy without `--env`**: that would deploy the `-dev` Workers.
- Later deployments keep the secrets, so they do not need `--secrets-file`.
- The portal warns that the `TRANSLATION` binding is missing. That is expected: translation only runs on a
  developer's PC.

### 7.3 Check them in the dashboard

Open [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages**. You should see
`athena-tenant-production`, `athena-notification-production`, `athena-academic-production`,
`athena-identity-production` and `athena-portal-production`. For each one, open **Settings**:

1. **Variables and Secrets** lists the names from 6.6. The values stay hidden.
2. Tenant, identity, academic and notification have a `HYPERDRIVE` binding. Tenant and academic also
   have their file bucket.
3. No `workers.dev` address or preview URL is on. Only the portal has a route: `*.your-domain/*`.

### 7.4 Point the domain at the portal

The owner console needs a record too. `*` covers it; without `*`, add `console-athena-staging` (and
`console-athena-prod`) the same way as in step 1.

1. In the dashboard open your domain → **DNS** → **Records** and add: type `AAAA`, name `*`, address
   `100::`, **Proxied**. The address is a placeholder; the portal's route receives the traffic.
   **On `kayanest.app`, or any domain with other sites,** `*` also answers for names that don't exist, which then
   show a Cloudflare error; names with their own record keep working. Without `*`, add one record per school
   address, such as `akoma-athena-staging`. Skip step 2 unless those settings suit the other sites too: they
   apply to the whole domain.
2. Under **SSL/TLS**, choose **Full (strict)** and turn on **Always Use HTTPS**.
3. Keep school addresses one level deep (`akoma.athena.example`). Cloudflare's free certificate does
   not cover deeper names such as `akoma.schools.athena.example`.

### 7.5 First sign-in

1. Open `https://akoma.athena.example/auth/forgot-password` and enter the administrator's email.
2. Open the link in the email, choose a password, and sign in.
3. Follow the setup checklist on the dashboard.
4. Run the smoke test in section 10.

**The owner console, the first time:**

1. Open the console's address (`NUXT_CONSOLE_URL`) and choose **First time here, or forgot your password?**
2. Enter the email from 6.2, open the link in the email and choose a password of at least 12 characters.
3. Sign in, scan the code with an authenticator app and enter the six digits.
4. Save the recovery codes in your password manager. They are shown once.
5. Put Cloudflare Access in front of it (6.8).

### 7.6 Change a secret later

1. **Workers & Pages** → the Worker → **Settings** → **Variables and Secrets**.
2. Edit the secret, or choose **Add** and the type **Secret** for a new one, then **Deploy**.

- The internal token must be changed on **all five** Workers. Requests between them fail until the last
  one is done, so do it at a quiet time.
- Never change `NITRO_TWO_FACTOR_ENCRYPTION_KEY`. Change `NITRO_MAIL_ENCRYPTION_KEY` only together with
  the previous-keys setting in section 3.
- Add ordinary (non-secret) variables to `wrangler.jsonc`, not the dashboard. The next deployment
  removes plain variables that exist only in the dashboard.

### 7.7 Choose the sender addresses

Emails can come from different addresses depending on what they are about. All four are optional; an empty
one uses `NITRO_DEFAULT_MAIL_FROM_EMAIL`. Add them to `services/notification/.env.<environment>.json` and
deploy the notification service.

| Setting | Used for | Example |
| --- | --- | --- |
| `NITRO_DEFAULT_MAIL_FROM_ACCOUNT` | Passwords, verification, security notices | `no-reply@athena.example` |
| `NITRO_DEFAULT_MAIL_FROM_INVITATION` | Invitations to join a school | `welcome@athena.example` |
| `NITRO_DEFAULT_MAIL_FROM_ADMISSIONS` | Applications, offers and decisions | `admissions@athena.example` |
| `NITRO_DEFAULT_MAIL_REPLY_TO` | Where replies to any of them go | `support@athena.example` |

- Your mail provider must allow every From address. With Resend, verifying the domain covers them all.
- The Reply-to address needs a real inbox. A From address does not.
- A school with its own mail server sets its own addresses in **Settings → Email**; these four don't apply to it.

### 7.7a Working without internet

Nothing to switch on: the service worker (`/sw.js`) is part of the portal, and it needs HTTPS, which every address here has.

- **First visit:** a teacher signs in once with internet on their own device and sets a PIN (Settings › Offline). The app's files
  and their data are then loaded in the background. This happens per browser and per school address.
- **New versions:** the next visit with internet shows the new version and replaces the kept files. Unsent changes stay.
- **Migrations before code:** the server records each change in `academic.applied_changes`. The deployment workflow applies
  migrations first; do the same by hand.
- **Changing `NUXT_APP_SECRET`.** The key that opens a device comes from it. Put the old value in the secret
  `NUXT_PREVIOUS_APP_SECRET` for 7 days, so devices can still open what they kept, including unsent changes; then remove it.
  Everybody has to sign in again.
- **Free Workers plan:** the marks and registers of a teacher are prepared in one request to academic-service. Look for
  "exceeded CPU" in its logs with a full school before relying on it.

### 7.8 Add another school

1. **It asks:** the school fills in the form at `/request-school` on the system's own address, which **Find your
   school** links to, and confirms its email. You get an email. In the console open **Requests**, check the details
   and choose **Review and approve** or **Decline**. One email address can send 3 requests
   a day, and Turnstile (6.7) protects the form.
   **Or you add it:** in the console open **Schools → Create school**.
   Either way the school, its address and its administrator's invitation are created together; no deployment is
   needed. If that email could not be sent or went to a wrong address, open the school there and send it again.
   The address is the short name plus `NITRO_SCHOOL_HOST_SUFFIX` in `services/identity/wrangler.jsonc`. It works
   when the portal's route and a DNS record cover it: one `*` record covers every school (7.4).
2. For a school that wants its **own domain** (`portal.school.edu.gh`), set up
   [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/)
   custom hostnames, add a route for the hostname, and add a row to `tenant.domains`.

## 8. Update it: manual and automatic deployments

| | A. GitHub Actions (recommended) | B. Cloudflare Git connection | C. Terminal |
| --- | --- | --- | --- |
| Set up in | GitHub, once | Cloudflare, once per Worker | Nothing |
| Manual | **Run workflow** button | **Retry build** or a deploy hook | The commands in 7.2 without `--secrets-file` |
| Automatic | After CI passes on `main` | On every push to `main` | No |
| Waits for the tests | Yes | No | You run them |
| Applies migrations | Yes, before the code | **No** | You run them |
| Deploys in the right order | Yes | **No**, all at the same time | Yes, if you follow it |

Choose **A or B, not both**, or every push deploys twice.

### 8.1 Set up GitHub Actions (once)

[`deploy.yml`](../../.github/workflows/deploy.yml) decides when to deploy, and
[`deploy-environment.yml`](../../.github/workflows/deploy-environment.yml) does it: check the settings,
build, migrate, deploy the five Workers in order, then test the site. Finish 7.2 for an environment
before using it here.

**1. Create a Cloudflare API token.** In the Cloudflare dashboard open **Account API tokens** →
**Create Token**, and pick the **Edit Cloudflare Workers** template.

- Add **Hyperdrive: Read**. The template does not include it and four of the Workers use Hyperdrive.
- Add **Queues: Edit**. The template does not include it and the notification Worker uses a queue (6.4c). A token
  you made earlier needs it too: open the token, choose **Edit** and add it.
- Limit the token to your account and your one domain, then copy it. It is shown once.

**2. Copy the account ID.** **Workers & Pages** → **Account Details** → **Account ID**.

**3. Save them in GitHub.** In the repository open **Settings** → **Secrets and variables** →
**Actions**.

| Tab | Name | Value |
| --- | --- | --- |
| Secrets | `CLOUDFLARE_API_TOKEN` | The token from step 1 |
| Secrets | `CLOUDFLARE_ACCOUNT_ID` | The ID from step 2 |
| Secrets | `STAGING_MIGRATION_DATABASE_URL` | Staging: the **owner** role's **direct** URL (6.1) |
| Secrets | `PRODUCTION_MIGRATION_DATABASE_URL` | Production: the same kind of URL |
| Variables | `STAGING_SITE_URL` | The system's own address for staging, now `https://athena-staging.kayanest.app` |
| Variables | `PRODUCTION_SITE_URL` | The system's own address, such as `https://athena.example` |

The app's own secrets (6.6) stay in Cloudflare. Never copy them to GitHub.

**4. Push the workflows to `main`.** GitHub only shows the **Run workflow** button once `deploy.yml` is
on the default branch. The values from 6.5 must be committed too.

**Protect production, if your GitHub plan allows it.** Under **Settings** → **Environments**, create
`staging` and `production`. On `production`:

- add yourself under **Required reviewers**, so each deployment waits for approval;
- under **Deployment branches**, allow only `main`;
- save `MIGRATION_DATABASE_URL` as an environment secret. It then replaces
  `PRODUCTION_MIGRATION_DATABASE_URL`: put any text in that one, because it may not be missing.

For a **private** repository, environments need GitHub Pro or Team, and required reviewers need
Enterprise ([GitHub's rules](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)).
Without them, keep production manual (8.2) and give write access only to people who may deploy.

### 8.2 Manual deployment: the button

1. In GitHub open **Actions** → **Deploy** → **Run workflow**.
2. Keep the branch on `main`, choose **staging**, and select **Run workflow**.
3. When it is green, test staging, then repeat with **production**.

The tests run first. Production is skipped when another branch is selected.

### 8.3 Automatic deployment

Nothing deploys by itself until you turn it on. In **Settings** → **Secrets and variables** →
**Actions** → **Variables**, add:

| Variable | Value | Effect |
| --- | --- | --- |
| `AUTO_DEPLOY_STAGING` | `true` | A push to `main` deploys staging once CI passes |
| `AUTO_DEPLOY_PRODUCTION` | `true` | Production follows when staging deployed and passed its check |

Start with staging only and deploy production with the button. Turn on the second once you trust the
tests: with it, a merge reaches real schools without anyone looking, unless you set required reviewers.
To pause automatic deployments, change the value to `false`.

```text
push to main → CI (lint, types, tests, build, database) → staging → site check → production → site check
```

**Bot Fight Mode and the site check.** Cloudflare's Bot Fight Mode refuses GitHub's servers, and the free plan
has no exception for one address. The deployment then succeeds with a warning instead of checking the site:
open it and sign in yourself. Production never follows such a staging run by itself; start it with the button.

A failure at any step stops everything after it. The Workers deploy one by one, so if one fails, the
earlier ones are already new. That is safe while changes stay compatible (section 9); fix the cause and
run it again.

### 8.4 Alternative: connect Git in the Cloudflare dashboard

This needs no GitHub secrets, but it does **not** run migrations, wait for CI or keep the order. Use it
only if you apply migrations yourself **before** you push. Do this for each of the five Workers:

1. **Workers & Pages** → the Worker, for example `athena-tenant-production` → **Settings** → **Builds**
   → **Connect**, then choose the GitHub repository and the branch `main`.
2. Enter the build settings, replacing the folder and package name for each Worker:

   | Setting | Tenant | Portal |
   | --- | --- | --- |
   | Root directory | `services/tenant` | `apps/portal` |
   | Build command | `pnpm -w exec turbo run build --filter=@athena/tenant-service` | `pnpm -w exec turbo run build --filter=@athena/portal` |
   | Deploy command | `pnpm exec wrangler deploy --env production` | The same |
   | Build watch paths, include | `services/tenant/*`, `packages/*`, `pnpm-lock.yaml` | `apps/portal/*`, `packages/*`, `pnpm-lock.yaml` |

3. Under **Branch control**, turn off **Enable Preview Builds**, so other branches never build with
   production settings.

- **Automatic:** every push to `main` that touches the watched paths builds and deploys that Worker.
- **Manual:** **Deployments** → **View Build History** → the menu next to a build → **Retry build**. Or
  create a hook under **Settings** → **Builds** → **Deploy Hooks** and send it a `POST` request. Anyone
  with the hook's address can start a build, so treat it as a password.
- **To stop:** **Settings** → **Builds** → **Disconnect**.

Cloudflare allows 20 minutes per build and, on the paid plan, 6,000 build minutes a month
([limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)).

## 9. Releases, rollback and backups

**Every release**

1. Deploy to staging and test it.
2. If the release has a migration, take a Neon branch or snapshot of production.
3. Deploy production (8.2 or 8.3). With 8.4 or the terminal, first run `pnpm db:migrate` with the owner
   role's direct URL.
4. If the migration added a table or schema, run `pnpm db:rls-check` as `athena_app` (6.3). A new
   schema also needs the grants in 4.1.
5. Run the smoke test in section 10.

**Rules**

- Expand → backfill → switch → contract; never a destructive change in the same release.
- Never use `drizzle-kit push` against staging or production.

**Roll back code.** Do the portal first, then any other Worker that changed:

- Dashboard: **Workers & Pages** → the Worker → **Deployments** → the three dots beside the version →
  **Rollback**. The commit is in the version's message when GitHub deployed it.
- Terminal:

  ```bash
  pnpm --filter @athena/portal exec wrangler rollback --env production
  ```

Turn off `AUTO_DEPLOY_PRODUCTION` first, or the next push deploys the broken code again. Rolling back
code does not undo a migration. That is why migrations must work with the previous version too.

**Watch live logs**

```bash
pnpm --filter @athena/portal exec wrangler tail --env production
```

**Backups:** set Neon's history window to at least 7 days, and practise a restore into a new branch
before going live. Add an uptime check on `https://akoma.athena.example/auth/login`.

## 10. Smoke test after a deployment

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://akoma.athena.example/auth/login
```

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://akoma.athena.example/api/dashboard
```

```bash
curl -sI https://akoma.athena.example/auth/login
```

- [ ] The sign-in page returns `200`; `/api/dashboard` signed out returns `401`.
- [ ] Headers include `x-content-type-options`, `x-frame-options`, `referrer-policy` and
      `permissions-policy`.
- [ ] The dashboard loads in a few seconds at most. If not, check that the database region is close and that
      the Hyperdrive binding is in use.
- [ ] An address with no school (`https://nothing.athena.example`) does not show a school.
- [ ] `/console/login` and `/api/platform/schools` on a school's address return `404`.
- [ ] The console's address asks for Cloudflare Access before it shows anything (6.8).
- [ ] In the Cloudflare dashboard, only the portal has a public address; the four services have no
      `workers.dev` or preview URL.
- [ ] The session cookie is `Secure` and `HttpOnly` and has no `Domain`.
- [ ] `pnpm db:rls-check` as `athena_app` passes against production.
- [ ] Section 16 of the [testing guide](../testing/end-to-end-testing.md) passes.

### Production to-dos: before real learner data goes in

- [ ] Move to the **Workers Paid plan**, then switch password hashing to full strength: in
      `packages/platform/src/password.ts` comment out the `10_000` line, uncomment the `100_000` line, and
      deploy `identity`. Existing passwords keep working and are upgraded at each person's next sign-in.
- [ ] Move production from `athena-prod.kayanest.app` to the system's own domain: change the production block in
      `apps/portal/wrangler.jsonc`, `NITRO_SCHOOL_HOST_SUFFIX` in `services/identity/wrangler.jsonc`,
      the DNS records, the hosts in `tenant.domains` and `PRODUCTION_SITE_URL`.
- [ ] Staging has passed the full testing guide with two schools.
- [ ] The privacy policy and terms were reviewed for the Data Protection Act, 2012 (Act 843).
- [ ] A restore from backup has been practised.
- [ ] Cloudflare, Neon, GitHub and SMTP accounts use two-factor authentication.
- [ ] Decide whether people may still sign up as a learner or guardian by themselves; keep self sign-up
      off until then.

## 11. Troubleshooting quick reference

| Symptom                                      | Likely cause                                                   |
| -------------------------------------------- | -------------------------------------------------------------- |
| `relation "tenant.domains" does not exist`   | Migration not applied to the service's database                |
| Login returns 500 from tenant-service        | `NITRO_DATABASE_URL` missing/wrong, or schema missing          |
| `DATABASE_URL_NOT_CONFIGURED`                | No Hyperdrive binding and no `NITRO_DATABASE_URL`              |
| Portal 500 `Service TENANT returned 500`     | Tenant service DB error; check tenant logs first               |
| Portal fails to start: secret error          | `NUXT_APP_SECRET` / `NUXT_INTERNAL_SERVICE_TOKEN` missing or < 32 chars |
| `401 INTERNAL_AUTH_REQUIRED` between services | Internal token missing or different between caller and callee |
| Auth endpoints return 503 outside dev        | `AUTH_RATE_LIMITER` binding missing                            |
| `permission denied for schema …`             | `athena_app` is missing the grants in section 4.1              |
| Error 1102, or "Exceeded CPU limit"          | The Free plan's 10 ms limit; see section 2                     |
| Deploy fails with "… is required"           | A secret is missing from the secrets file, or has the wrong prefix (6.6) |
| Tenant rows visible without context          | Runtime role is superuser/BYPASSRLS (e.g. `neondb_owner`)      |
| Session missing on second domain             | Expected: host-only cookies are per domain                     |
| `ECONNREFUSED` on service URLs in production | Service bindings not configured; portal fell back to localhost |
| Migration says no changes but tables missing | Wrong database/URL, or direct vs pooled Neon branch            |
| Deploy workflow: "… is empty for staging"    | A GitHub secret or variable from 8.1 is missing                |
| Deploy workflow: Cloudflare authentication or permission error | The API token expired, or lacks a permission from 8.1 |
| Deploy workflow never starts by itself       | CI failed, or `AUTO_DEPLOY_STAGING` is not `true` (8.3)        |
| Deploy warns "Deployed, but not checked"     | Bot Fight Mode refused GitHub; check the site yourself (8.3)    |
| No **Run workflow** button                   | `deploy.yml` is not on `main` yet                              |
| Cloudflare build: missing entry point or name mismatch | **Root directory** is not the Worker's own folder (8.4) |
| A variable set in the dashboard disappeared  | A deployment removed it; put it in `wrangler.jsonc` (7.6)      |
