import { uuidv7 } from "@athena/domain-kit";
import { hashPassword } from "@athena/platform";
import { eq } from "drizzle-orm";
import { createDatabase, withTenant } from "./client";
import { memberships, tenantDomains, tenants, users } from "./schema";

/**
 * Local demo data: Akoma Learning Centre on akoma.localhost, and with --samples one empty tenant for each
 * type of school, ready for the files in docs/testing/test-data.
 *
 * Refuses to run against anything but a local database unless ATHENA_ALLOW_SEED=1 is set, and
 * never changes an existing user's password unless --reset-admin-password is passed.
 */
const databaseUrl = process.env["DATABASE_URL"] ?? process.env["NITRO_DATABASE_URL"];
if (!databaseUrl) {
  console.error("Set DATABASE_URL (or NITRO_DATABASE_URL) for the seed target.");
  process.exit(1);
}

const LOCAL_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "postgres",
  "db",
]);
const target = new URL(databaseUrl);
if (!LOCAL_HOSTS.has(target.hostname) && process.env["ATHENA_ALLOW_SEED"] !== "1") {
  console.error(
    `Refusing to seed ${target.hostname}: the demo seed is for local databases only. `
    + "Set ATHENA_ALLOW_SEED=1 to override deliberately.",
  );
  process.exit(1);
}

const resetAdminPassword = process.argv.includes("--reset-admin-password");
const db = createDatabase(databaseUrl, { max: 1 });

const adminPassword = process.env["ATHENA_SEED_ADMIN_PASSWORD"] ?? "ChangeMe123!";

type SeedTenant = {
  slug: string;
  name: string;
  adminName: string;
  hosts: string[];
  defaultLocale?: "en" | "fr";
  timezone?: string;
  selfSignupEnabled?: boolean;
};

/** One empty tenant for each type of school; their data comes from the files in docs/testing/test-data. */
const samples = [
  { slug: "little-adinkra", name: "Little Adinkra Pre-School" },
  { slug: "nhyira", name: "Nhyira Basic School" },
  { slug: "cedar-grove", name: "Cedar Grove Primary School", timezone: "Africa/Nairobi" },
  { slug: "mount-odwira", name: "Mount Odwira Senior High School" },
  { slug: "eko-heights", name: "Eko Heights School", timezone: "Africa/Lagos" },
  { slug: "sankofa-tech", name: "Sankofa Technical Institute" },
  {
    slug: "baobab",
    name: "Collège Supérieur Baobab",
    timezone: "Africa/Abidjan",
    defaultLocale: "fr" as const,
  },
  { slug: "adansi", name: "Adansi University of Applied Sciences" },
  { slug: "kente-digital", name: "Kente Digital Academy" },
].map((school): SeedTenant => ({
  ...school,
  adminName: `${school.name} Administrator`,
  hosts: [`${school.slug}.localhost`],
}));

/** Creates what is missing and leaves the rest alone, so it can run again. */
async function seedTenant({ slug, name, adminName, hosts, defaultLocale = "en", timezone = "Africa/Accra", selfSignupEnabled = false }: SeedTenant) {
  const existing = await db.query.tenants.findFirst({
    where: { slug },
  });
  const [tenant] = existing
    ? [existing]
    : await db
        .insert(tenants)
        .values({
          id: uuidv7(),
          slug,
          name,
          status: "active",
          selfSignupEnabled,
          defaultLocale,
          timezone,
        })
        .returning();
  if (!tenant) throw new Error(`Failed to create ${name}`);

  if (selfSignupEnabled && !tenant.selfSignupEnabled) {
    await db.update(tenants).set({ selfSignupEnabled: true }).where(eq(tenants.id, tenant.id));
  }

  const mainHost = `${slug}.localhost`;
  for (const host of hosts) {
    const domain = await db.query.tenantDomains.findFirst({
      where: { host },
    });
    if (!domain) {
      await db.insert(tenantDomains).values({
        id: uuidv7(),
        tenantId: tenant.id,
        host,
        isPrimary: host === mainHost,
        verifiedAt: new Date(),
      });
    }
  }

  const email = `admin@${mainHost}`;
  const known = await db.query.users.findFirst({
    where: { email },
  });
  const keepsPassword = Boolean(known) && !resetAdminPassword;
  const signIn = keepsPassword
    ? null
    : {
        passwordHash: await hashPassword(adminPassword),
        status: "active" as const,
        emailVerifiedAt: new Date(),
      };
  const [admin] = known || !signIn
    ? [known]
    : await db.insert(users).values({
        id: uuidv7(),
        email,
        name: adminName,
        ...signIn,
      }).returning();
  if (!admin) throw new Error(`Failed to create ${email}`);
  if (known && signIn) await db.update(users).set(signIn).where(eq(users.id, known.id));

  // Memberships are tenant-scoped and protected by row-level security.
  await withTenant(db, tenant.id, async (tx) => {
    const membership = await tx.query.memberships.findFirst({
      where: { userId: admin.id, tenantId: tenant.id },
    });
    if (!membership) {
      await tx.insert(memberships).values({
        id: uuidv7(),
        tenantId: tenant.id,
        userId: admin.id,
        role: "tenant_admin",
        status: "active",
      });
    }
  });

  console.log(`  ${tenant.name}: http://${mainHost}:3000, ${email}${keepsPassword
    ? " (password unchanged)"
    : ""}`);
}

console.log("Seeding Athena database");
await seedTenant({
  slug: "akoma",
  name: "Akoma Learning Centre",
  adminName: "Akoma Administrator",
  hosts: [
    "localhost",
    "127.0.0.1",
    "[::1]",
    "akoma.localhost",
    "admin.akoma.localhost",
  ],
  selfSignupEnabled: true,
});
if (process.argv.includes("--samples")) {
  for (const school of samples) await seedTenant(school);
}
console.log(`  password for new accounts: ${adminPassword}`);
console.log("  Pass --samples for one school of each type, --reset-admin-password to reset the passwords above.");

await db.$client.end();
