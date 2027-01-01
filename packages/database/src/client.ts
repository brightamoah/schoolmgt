import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { relations } from "./relations";

export type CreateDatabaseOptions = {
  /** Maximum pool size. Per-request Worker clients should keep this small. */
  max?: number;
};

export function createDatabase(connectionString: string, options: CreateDatabaseOptions = {}) {
  return drizzle({
    connection: {
      url: connectionString,
      max: options.max ?? 10,
    },
    relations,
    logger: false,
  });
}

export type Database = ReturnType<typeof createDatabase>;
export type DatabaseTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything a query module can run against: the root client or an open transaction. */
export type DbClient = Database | DatabaseTransaction;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function assertUuid(value: string, label: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error(`${label} must be a valid UUID.`);
}

/**
 * Additionally exposes one user's own rows across every tenant inside the current transaction.
 * Call it only after the user is authenticated (or has proved inbox ownership with a token).
 */
export async function setUserContext(tx: DatabaseTransaction, userId: string): Promise<void> {
  assertUuid(userId, "setUserContext userId");
  await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`);
}

const SCHOOL_SCOPE = Symbol("athena.schools");
type ScopedDatabase = Database & { [SCHOOL_SCOPE]?: readonly string[] };

/** The setting row-level security reads: a PostgreSQL array, or empty for every school. */
function schoolSetting(schools: readonly string[] | null | undefined): string {
  if (!schools) return "";
  for (const id of schools) assertUuid(id, "school scope");
  return `{${schools.join(",")}}`;
}

/** The same client, but every `withTenant` on it sees only these schools; `null` means every school. */
export function forSchools(db: Database, schools: readonly string[] | null): Database {
  if (!schools) return db;
  const scoped = Object.create(db) as ScopedDatabase;
  scoped[SCHOOL_SCOPE] = [...schools];
  return scoped;
}

/** Limits the rest of the transaction to these schools; `null` opens every school of the tenant. */
export async function setSchoolScope(tx: DatabaseTransaction, schools: readonly string[] | null): Promise<void> {
  const [row] = await tx.execute<{ enforced: boolean }>(sql`
    select set_config('app.institution_ids', ${schoolSetting(schools)}, true),
      row_security_active('identity.memberships') as enforced
  `);
  // An owner role skips row-level security. Showing somebody every school would be worse than an error.
  if (schools && !row?.enforced) {
    throw new Error(
      "The database role skips row-level security, so schools cannot be kept apart. Connect the services as athena_app "
      + "(docs/architecture/data/drizzle-and-migrations.md, section \"Database roles\").",
    );
  }
}

/** The schools the transaction is limited to now; `null` means every school. */
export async function readSchoolScope(tx: DatabaseTransaction): Promise<string[] | null> {
  const [row] = await tx.execute<{ scope: string | null }>(sql`select current_setting('app.institution_ids', true) as scope`);
  return row?.scope
    ? row.scope.slice(1, -1).split(",").filter(Boolean)
    : null;
}

/**
 * Runs one step over every school of the tenant, then limits the transaction again. Only for checks that would
 * be wrong otherwise, such as whether anybody still needs a record. Never return what it reads to people.
 */
export async function acrossSchools<T>(tx: DatabaseTransaction, step: () => Promise<T>): Promise<T> {
  const [row] = await tx.execute<{ scope: string | null }>(sql`select current_setting('app.institution_ids', true) as scope`);
  const scope = row?.scope ?? "";
  if (!scope) return step();
  await setSchoolScope(tx, null);
  const result = await step();
  await tx.execute(sql`select set_config('app.institution_ids', ${scope}, true)`);
  return result;
}

/**
 * Runs a transaction with the tenant context set for row-level security. Tenant-scoped tables
 * (memberships, sessions, auth tokens, mail settings) return no rows and reject writes outside it.
 * Keep the explicit `tenantId` predicate in queries as well: RLS is the second line of defence.
 */
export async function withTenant<T>(
  db: Database,
  tenantId: string,
  fn: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T> {
  assertUuid(tenantId, "withTenant tenantId");
  const schools = (db as ScopedDatabase)[SCHOOL_SCOPE] ?? null;

  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    if (schools) await setSchoolScope(tx, schools);
    return fn(tx);
  });
}

/** Opens the owner console's own tables for the rest of the transaction. */
export async function setConsoleContext(tx: DatabaseTransaction): Promise<void> {
  await tx.execute(sql`select set_config('app.console', 'on', true)`);
}

/** Runs a transaction for the owner console, which belongs to no school. Never use it for a school's request. */
export async function withConsole<T>(db: Database, fn: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await setConsoleContext(tx);
    return fn(tx);
  });
}

/** Runs a transaction over every school's waiting emails. Only for the job that looks after the mail queue. */
export async function withMailWorker<T>(db: Database, fn: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.mail_worker', 'on', true)`);
    return fn(tx);
  });
}

type DatabaseCache = Map<string, Database>;
const processDatabases: DatabaseCache = new Map();

export type ResolveDatabaseOptions = {
  /** Hyperdrive (Workers) connection string; when present a request-scoped client is created. */
  hyperdriveConnectionString?: string | undefined;
  /** Direct connection string, used when there is no Hyperdrive (local dev, tests). */
  connectionString?: string | undefined;
};

/** True on Cloudflare and in its local runtime, where requests cannot share a connection. */
function isWorkersRuntime(): boolean {
  const { navigator } = globalThis as { navigator?: { userAgent?: string } };
  return navigator?.userAgent === "Cloudflare-Workers";
}

/**
 * Returns a database client without leaking connections:
 * - On Workers (with or without Hyperdrive), sockets cannot be shared between requests, so a small client is
 *   created per request. Never call `end()` on it here: that rejects every later query with
 *   CONNECTION_ENDED. Workers drops the connection itself when the request ends.
 * - In Node, one pooled client is reused for the whole process.
 */
export function resolveDatabase(options: ResolveDatabaseOptions): Database | null {
  if (options.hyperdriveConnectionString) {
    return createDatabase(options.hyperdriveConnectionString, { max: 5 });
  }

  if (!options.connectionString) return null;
  if (isWorkersRuntime()) return createDatabase(options.connectionString, { max: 5 });

  let db = processDatabases.get(options.connectionString);
  if (!db) {
    db = createDatabase(options.connectionString);
    processDatabases.set(options.connectionString, db);
  }
  return db;
}
