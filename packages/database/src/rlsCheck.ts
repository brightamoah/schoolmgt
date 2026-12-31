/**
 * Proves tenant isolation for the runtime database role. Run it with the connection string the
 * services use (the restricted role, never the owner):
 *
 *   DATABASE_URL=postgres://athena_app:…@host/db pnpm db:rls-check
 *
 * Read-only apart from one INSERT that RLS must reject; that statement always runs inside a
 * transaction that is rolled back, so nothing is ever written.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";

/** Tenant-scoped tables after the schedule migration (17 + 6 `admissions` + 8 `billing` + 6 `student` + 4 `attendance` + 11 `assessment` + 5 `scheduling` + 2 organogram + 1 `audit` + 1 `communication` + absence requests and fee reminders). */
const EXPECTED_TENANT_TABLES = 66;

const connectionString = process.env["DATABASE_URL"] ?? process.env["NITRO_DATABASE_URL"];

if (!connectionString) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const sql = postgres(connectionString, {
  max: 1,
  onnotice: () => {},
});

let failures = 0;

function report(ok: boolean, label: string, detail: string) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}  (${detail})`);
  if (!ok) {
    failures++;
  }
}

/** Runs `work` in a transaction that is always rolled back. */
async function inRolledBackTransaction<T>(work: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  let result: T | undefined;
  await sql
    .begin(async (tx) => {
      result = await work(tx);
      throw new Error("__rollback__");
    })
    .catch((error: unknown) => {
      if (!(error instanceof Error && error.message === "__rollback__")) {
        throw error;
      }
    });
  return result as T;
}

try {
  const [role] = await sql<{ user: string; superuser: boolean; bypassRls: boolean }[]>`
    select current_user as "user", rolsuper as superuser, rolbypassrls as "bypassRls"
    from pg_roles where rolname = current_user
  `;
  console.log(`Connected as ${role?.user}\n`);

  report(!role?.superuser && !role?.bypassRls, "role is subject to RLS", `superuser=${role?.superuser}, bypassrls=${role?.bypassRls}`);

  // Every table with a tenant_id column must have RLS enabled and forced, except tenant.domains,
  // which host resolution reads before any tenant is known.
  const tables = await sql<{ name: string; enabled: boolean; forced: boolean }[]>`
    select n.nspname || '.' || c.relname as name, c.relrowsecurity as enabled, c.relforcerowsecurity as forced
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join information_schema.columns col
      on col.table_schema = n.nspname and col.table_name = c.relname and col.column_name = 'tenant_id'
    where c.relkind = 'r'
      and n.nspname in ('tenant', 'identity', 'notification', 'academic', 'student', 'attendance', 'assessment', 'billing', 'admissions', 'scheduling', 'audit', 'communication')
      and (n.nspname, c.relname) <> ('tenant', 'domains')
    order by 1
  `;
  for (const table of tables) {
    report(table.enabled && table.forced, `RLS on ${table.name}`, `enabled=${table.enabled}, forced=${table.forced}`);
  }
  // The owner console's tables belong to no school: without `app.console` nobody sees a row.
  const consoleTables = await sql<{ name: string; enabled: boolean; forced: boolean }[]>`
    select n.nspname || '.' || c.relname as name, c.relrowsecurity as enabled, c.relforcerowsecurity as forced
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and n.nspname = 'platform'
    order by 1
  `;
  for (const table of consoleTables) {
    report(table.enabled && table.forced, `RLS on ${table.name}`, `enabled=${table.enabled}, forced=${table.forced}`);
  }
  const [operators] = await sql<{ visible: number }[]>`select count(*)::int as visible from platform.operators`;
  report(operators?.visible === 0, "console accounts are hidden outside the console", `visible=${operators?.visible}`);

  if (tables.length < EXPECTED_TENANT_TABLES) {
    report(
      false,
      "all tenant tables exist",
      `found ${tables.length} of ${EXPECTED_TENANT_TABLES}; run pnpm db:migrate`,
    );
  }

  // Everything that belongs to a school must be hidden from people of the other schools.
  const unscoped = await sql<{ name: string }[]>`
    select n.nspname || '.' || c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join information_schema.columns col
      on col.table_schema = n.nspname and col.table_name = c.relname and col.column_name in ('institution_id', 'institution_ids')
    where c.relkind = 'r' and not exists (
      select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'school_scope' and not p.polpermissive
    )
    order by 1
  `;
  report(unscoped.length === 0, "every school's rows are kept apart", unscoped.map(row => row.name).join(", ") || "all tables");

  const [noContext] = await sql<{ count: number }[]>`select count(*)::int as count from identity.memberships`;
  report(noContext?.count === 0, "no tenant context hides every membership", `${noContext?.count} visible`);

  const [tenant] = await sql<{ id: string; slug: string }[]>`
    select id, slug from tenant.tenants order by created_at limit 1
  `;

  if (!tenant) {
    report(false, "a tenant exists", "seed the database first (pnpm db:seed)");
  }
  else {
    const own = await inRolledBackTransaction(async (tx) => {
      await tx`select set_config('app.tenant_id', ${tenant.id}, true)`;
      const [row] = await tx<{ count: number }[]>`select count(*)::int as count from identity.memberships`;
      return row?.count ?? 0;
    });
    report(own > 0, `tenant "${tenant.slug}" sees its own memberships`, `${own} visible`);

    const other = await inRolledBackTransaction(async (tx) => {
      await tx`select set_config('app.tenant_id', ${randomUUID()}, true)`;
      const [row] = await tx<{ count: number }[]>`select count(*)::int as count from identity.memberships`;
      return row?.count ?? 0;
    });
    report(other === 0, "another tenant sees none of them", `${other} visible`);

    const writeBlocked = await inRolledBackTransaction(async (tx) => {
      await tx`select set_config('app.tenant_id', ${tenant.id}, true)`;
      const [user] = await tx<{ id: string }[]>`select id from identity.users limit 1`;
      if (!user) {
        return "no user to test with";
      }
      try {
        await tx`savepoint probe`;
        await tx`
          insert into identity.memberships (tenant_id, user_id)
          values (${randomUUID()}, ${user.id})
        `;
        return "insert was allowed";
      }
      catch (error) {
        await tx`rollback to savepoint probe`;
        const code = (error as { code?: string }).code;
        return code === "42501"
          ? "blocked"
          : `failed with ${code ?? "unknown error"}`;
      }
    });
    report(writeBlocked === "blocked", "writing a row for another tenant is rejected", writeBlocked);
  }

  console.log(failures === 0
    ? "\nTenant isolation works for this role."
    : `\n${failures} check(s) failed.`);
  process.exitCode = failures === 0
    ? 0
    : 1;
}
finally {
  await sql.end({ timeout: 5 });
}
