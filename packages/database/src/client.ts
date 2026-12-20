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

  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}

type DatabaseCache = Map<string, Database>;
const processDatabases: DatabaseCache = new Map();

export type ResolveDatabaseOptions = {
  /** Hyperdrive (Workers) connection string; when present a request-scoped client is created. */
  hyperdriveConnectionString?: string | undefined;
  /** Fallback connection string for Node (local dev, tests). */
  connectionString?: string | undefined;
  /** Registers the client shutdown with the Worker request lifetime. */
  waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
};

/**
 * Returns a database client without leaking connections:
 * - On Workers (Hyperdrive), sockets cannot be shared between requests, so a small client is
 *   created per request and closed through `waitUntil` once the response is sent.
 * - In Node, one pooled client is reused for the whole process.
 */
export function resolveDatabase(options: ResolveDatabaseOptions): Database | null {
  if (options.hyperdriveConnectionString) {
    const db = createDatabase(options.hyperdriveConnectionString, { max: 5 });
    options.waitUntil?.(db.$client.end({ timeout: 5 }));
    return db;
  }

  if (!options.connectionString) return null;

  let db = processDatabases.get(options.connectionString);
  if (!db) {
    db = createDatabase(options.connectionString);
    processDatabases.set(options.connectionString, db);
  }
  return db;
}
