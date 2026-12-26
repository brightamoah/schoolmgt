import postgres from "postgres";

const connectionString = process.env["DATABASE_URL"] ?? process.env["NITRO_DATABASE_URL"];

if (!connectionString) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const target = new URL(connectionString);
const sql = postgres(connectionString, { max: 1 });

try {
  const [row] = await sql<{
    database: string;
    user: string;
    version: string;
    uuidv7: string | null;
    tenants: string | null;
    domains: string | null;
    users: string | null;
    tokens: string | null;
    mailSettings: string | null;
    migrations: string | null;
    superuser: boolean;
    bypassRls: boolean;
  }[]>`
    select
      current_database() as database,
      current_user as "user",
      version() as version,
      to_regprocedure('uuidv7()')::text as uuidv7,
      to_regclass('tenant.tenants')::text as tenants,
      to_regclass('tenant.domains')::text as domains,
      to_regclass('identity.users')::text as users,
      to_regclass('identity.auth_tokens')::text as tokens,
      to_regclass('notification.mail_settings')::text as "mailSettings",
      -- The runtime role may not open the drizzle schema, and to_regclass() fails on it. The catalogue is readable.
      (
        select n.nspname || '.' || c.relname
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'drizzle' and c.relname = '__drizzle_migrations'
      ) as migrations,
      r.rolsuper as superuser,
      r.rolbypassrls as "bypassRls"
    from pg_roles r
    where r.rolname = current_user
  `;

  console.log("Athena database check");
  console.log("=====================");
  console.log(`target:    ${target.hostname}:${target.port || "5432"}${target.pathname}`);
  console.log(`database:  ${row?.database ?? "unknown"}`);
  console.log(`user:      ${row?.user ?? "unknown"}`);
  console.log(`version:   ${row?.version ?? "unknown"}`);
  console.log(`uuidv7():  ${row?.uuidv7 ?? "MISSING"}`);
  console.log(`tenant.tenants:   ${row?.tenants ?? "MISSING"}`);
  console.log(`tenant.domains:   ${row?.domains ?? "MISSING"}`);
  console.log(`identity.users:   ${row?.users ?? "MISSING"}`);
  console.log(`identity.auth_tokens:  ${row?.tokens ?? "MISSING"}`);
  console.log(`notification.mail_settings: ${row?.mailSettings ?? "MISSING"}`);
  console.log(`migration table:  ${row?.migrations ?? "MISSING"}`);

  console.log(`superuser: ${row?.superuser ? "YES" : "no"}   bypassrls: ${row?.bypassRls ? "YES" : "no"}`);

  if (row?.superuser || row?.bypassRls) {
    console.log("");
    console.log(
      "WARNING: this role bypasses row-level security, so tenant isolation is NOT enforced.",
    );
    console.log(
      "Run the services as a NOSUPERUSER NOBYPASSRLS role (see docs/architecture/data/drizzle-and-migrations.md).",
    );
    if (process.env["ENVIRONMENT"] && process.env["ENVIRONMENT"] !== "dev") process.exitCode = 4;
  }

  if (!row?.uuidv7) {
    console.log("");
    console.log("uuidv7() is not available. Use PostgreSQL 18+ (or a provider that ships uuidv7()).");
    process.exitCode = 3;
  }

  if (!row?.domains) {
    console.log("");
    console.log("The schema is not migrated. Run: pnpm db:migrate");
    process.exitCode = 2;
  }
  else {
    const tenants = await sql<{ slug: string; name: string; selfSignup: boolean }[]>`
      select slug, name, self_signup_enabled as "selfSignup" from tenant.tenants order by slug
    `;
    const domains = await sql<{ host: string; slug: string }[]>`
      select d.host, t.slug
      from tenant.domains d
      join tenant.tenants t on t.id = d.tenant_id
      order by d.host
    `;

    console.log("");
    console.log(`tenants (${tenants.length}): ${tenants.map(t => `${t.slug} (${t.name}${t.selfSignup ? ", self-signup on" : ""})`).join(", ") || "NONE"}`);
    console.log(`domains (${domains.length}): ${domains.map(d => d.host).join(", ") || "NONE"}`);

    const rls = await sql<{ table: string; enabled: boolean; forced: boolean }[]>`
      select n.nspname || '.' || c.relname as table, c.relrowsecurity as enabled, c.relforcerowsecurity as forced
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where (n.nspname, c.relname) in (
        ('identity', 'memberships'), ('identity', 'sessions'), ('identity', 'auth_tokens'),
        ('notification', 'mail_settings')
      )
      order by 1
    `;
    console.log(`rls:       ${rls.map(r => `${r.table}=${r.enabled && r.forced
      ? "forced"
      : r.enabled ? "enabled" : "OFF"}`).join(", ")}`);
    if (rls.some(r => !r.enabled || !r.forced)) {
      console.log("Row-level security is not fully applied. Run: pnpm db:migrate");
      process.exitCode = 2;
    }

    if (!domains.some(d => d.host === "akoma.localhost")) {
      console.log("");
      console.log("akoma.localhost is missing. Run: pnpm db:seed");
    }
  }
}
catch (error) {
  console.error("Database check failed:", error);
  process.exitCode = 1;
}
finally {
  await sql.end();
}
