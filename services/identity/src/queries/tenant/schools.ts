import type { AppLocale, ModuleKey } from "@athena/contracts";
import type { DbClient } from "@athena/database";
import { tenantDomains, tenants } from "@athena/database";
import { eq, ilike, or } from "drizzle-orm";

// Used only by the platform routes, which work across schools. `tenant.tenants` and
// `tenant.domains` have no row-level security: they are read before any school is known.

const mainAddress = {
  domains: {
    where: {
      verifiedAt: { isNotNull: true },
    },
    columns: { host: true },
    orderBy: { isPrimary: "desc", createdAt: "asc" },
    limit: 1,
  },
} as const;

const schoolColumns = {
  id: true,
  name: true,
  slug: true,
  status: true,
  createdAt: true,
  blockedModules: true,
} as const;

type SchoolPage = { search: string | undefined; limit: number; offset: number };

/** One page of schools, newest first. `search` is a ready `ilike` pattern. */
export async function listSchools(db: DbClient, { search, limit, offset }: SchoolPage) {
  return db.query.tenants.findMany({
    ...(search
      ? {
          where: {
            OR: [
              {
                name: { ilike: search },
              },
              {
                slug: { ilike: search },
              },
            ],
          },
        }
      : {}),
    columns: schoolColumns,
    with: mainAddress,
    orderBy: { createdAt: "desc", id: "desc" },
    limit,
    offset,
  });
}

export async function countSchools(db: DbClient, search: string | undefined): Promise<number> {
  return db.$count(tenants, search
    ? or(ilike(tenants.name, search), ilike(tenants.slug, search))
    : undefined);
}

export async function findSchool(db: DbClient, id: string) {
  const school = await db.query.tenants.findFirst({
    where: { id },
    columns: schoolColumns,
    with: mainAddress,
  });
  return school ?? null;
}

/** Makes changes to one school wait for each other until the transaction ends. */
export async function lockSchool(db: DbClient, id: string) {
  await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, id)).for("update");
}

export async function setSchoolStatus(db: DbClient, id: string, status: "active" | "suspended") {
  await db.update(tenants).set({ status }).where(eq(tenants.id, id));
}

export async function setBlockedModules(db: DbClient, id: string, modules: ModuleKey[]) {
  await db.update(tenants).set({ blockedModules: modules }).where(eq(tenants.id, id));
}

type NewSchool = { id: string; name: string; slug: string; timezone: string; defaultLocale: AppLocale };

/** Adds the school; false when its short name is taken. */
export async function createSchool(db: DbClient, input: NewSchool): Promise<boolean> {
  const rows = await db
    .insert(tenants)
    .values({ ...input, status: "active" })
    .onConflictDoNothing({ target: tenants.slug })
    .returning({ id: tenants.id });
  return rows.length > 0;
}

/** Gives the school its main address; false when another school has it. */
export async function addSchoolAddress(db: DbClient, tenantId: string, host: string): Promise<boolean> {
  const rows = await db
    .insert(tenantDomains)
    .values({
      tenantId,
      host,
      isPrimary: true,
      // The system owns the domain these addresses are on, so there is nothing to verify.
      verifiedAt: new Date(),
    })
    .onConflictDoNothing({ target: tenantDomains.host })
    .returning({ id: tenantDomains.id });
  return rows.length > 0;
}

export async function isSchoolSlugTaken(db: DbClient, slug: string): Promise<boolean> {
  const school = await db.query.tenants.findFirst({
    where: { slug },
    columns: { id: true },
  });
  return school !== undefined;
}
