import { uuidv7 } from "@athena/domain-kit";
import { hashPassword } from "@athena/platform";
import { eq } from "drizzle-orm";
import { createDatabase, withTenant } from "./client";
import { memberships, tenantDomains, tenants, users } from "./schema";

/**
 * Local demo data: Akoma Learning Centre on akoma.localhost.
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

const tenantSlug = "akoma";
const tenantName = "Akoma Learning Centre";
const adminEmail = "admin@akoma.localhost";
const adminPassword = process.env["ATHENA_SEED_ADMIN_PASSWORD"] ?? "ChangeMe123!";

const existingTenant = await db.query.tenants.findFirst({
  where: { slug: tenantSlug },
});
const tenant
  = existingTenant
    ?? (
      await db
        .insert(tenants)
        .values({
          id: uuidv7(),
          slug: tenantSlug,
          name: tenantName,
          status: "active",
          selfSignupEnabled: true,
          defaultLocale: "en",
          timezone: "Africa/Accra",
        })
        .returning()
    )[0];

if (!tenant) throw new Error("Failed to create demo tenant");

if (existingTenant && !existingTenant.selfSignupEnabled) {
  await db.update(tenants).set({ selfSignupEnabled: true }).where(eq(tenants.id, tenant.id));
}

const hosts = [
  "localhost",
  "127.0.0.1",
  "[::1]",
  "akoma.localhost",
  "admin.akoma.localhost",
];
for (const host of hosts) {
  const existingDomain = await db.query.tenantDomains.findFirst({
    where: { host },
  });

  if (!existingDomain) {
    await db.insert(tenantDomains).values({
      id: uuidv7(),
      tenantId: tenant.id,
      host,
      isPrimary: host === "akoma.localhost",
      verifiedAt: new Date(),
    });
  }
}

const existingUser = await db.query.users.findFirst({
  where: { email: adminEmail },
});

let user = existingUser;
if (!user) {
  [user] = await db
    .insert(users)
    .values({
      id: uuidv7(),
      email: adminEmail,
      passwordHash: await hashPassword(adminPassword),
      name: "Akoma Administrator",
      status: "active",
      emailVerifiedAt: new Date(),
    })
    .returning();
}
else if (resetAdminPassword) {
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(adminPassword),
      status: "active",
      emailVerifiedAt: new Date(),
    })
    .where(eq(users.id, user.id));
}

if (!user) throw new Error("Failed to create demo user");
const admin = user;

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

console.log("Seeded Athena database");
console.log(`  tenant:   ${tenant.name} (${tenant.slug})`);
console.log(`  hosts:    ${hosts.join(", ")}`);
console.log(`  login:    ${adminEmail}`);
console.log(
  existingUser && !resetAdminPassword
    ? "  password: unchanged (pass --reset-admin-password to reset it)"
    : `  password: ${adminPassword}`,
);

await db.$client.end();
