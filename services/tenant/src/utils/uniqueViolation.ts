const UNIQUE_VIOLATION = "23505";

type PgErrorLike = {
  code?: unknown;
  constraint_name?: unknown;
  constraint?: unknown;
  cause?: unknown;
};

/** Walks the `cause` chain: Drizzle wraps driver (postgres-js / node-postgres) errors. */
function findUniqueViolation(error: unknown, depth = 0): PgErrorLike | null {
  if (!error || typeof error !== "object" || depth > 5) return null;
  const candidate = error as PgErrorLike;
  if (candidate.code === UNIQUE_VIOLATION) return candidate;
  return findUniqueViolation(candidate.cause, depth + 1);
}

/** True when the error (or anything in its `cause` chain) is a Postgres unique violation. */
export function isUniqueViolation(error: unknown): boolean {
  return findUniqueViolation(error) !== null;
}

/** The violated constraint or index name, when the driver reports it. */
export function uniqueViolationConstraint(error: unknown): string | null {
  const violation = findUniqueViolation(error);
  if (!violation) return null;
  const name = violation.constraint_name ?? violation.constraint;
  return typeof name === "string"
    ? name
    : null;
}
