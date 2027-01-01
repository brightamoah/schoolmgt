import { sql } from "drizzle-orm";
import { check, snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

export const tenantSchema = snakeCase.schema("tenant");

export const tenantStatusEnum = tenantSchema.enum("tenant_status", [
  "trial",
  "active",
  "past_due",
  "suspended",
  "offboarding",
  "deleted",
]);

export const localeEnum = tenantSchema.enum("locale", ["en", "fr", "es"]);

export const themePrimaryColorEnum = tenantSchema.enum("theme_primary_color", [
  "brand",
  "emerald",
  "green",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
]);

export const themeNeutralColorEnum = tenantSchema.enum("theme_neutral_color", [
  "zinc",
  "slate",
  "stone",
  "gray",
  "neutral",
  "mauve",
  "mist",
  "taupe",
  "olive",
]);

/** Parts of the system that can be switched off (`moduleKeySchema` in contracts). */
export const moduleEnum = tenantSchema.enum("module", [
  "admissions",
  "attendance",
  "timetable",
  "assessment",
  "fees",
  "announcements",
  "requests",
]);

/** Who must use two-step sign-in: `managers` hold a permission to manage settings, people, roles or money. */
export const twoFactorPolicyEnum = tenantSchema.enum("two_factor_policy", ["optional", "managers", "staff"]);

export const tenants = tenantSchema.table("tenants", t => ({
  id: t.uuid().primaryKey().default(sql`uuidv7()`),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  status: tenantStatusEnum().notNull().default("active"),
  selfSignupEnabled: t.boolean().notNull().default(false),
  twoFactorPolicy: twoFactorPolicyEnum().notNull().default("optional"),
  defaultLocale: localeEnum().notNull().default("en"),
  timezone: t.text().notNull().default("UTC"),
  primaryColor: themePrimaryColorEnum().notNull().default("brand"),
  neutralColor: themeNeutralColorEnum().notNull().default("zinc"),
  /** `r2://files/…` reference into the private bucket; never an address or the image itself. */
  logoUrl: t.text(),
  /** What the system owner does not allow in any school of this customer. */
  blockedModules: moduleEnum().array().notNull().default(sql`'{}'`),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}), table => [
  check("tenants_logo_ref_check", sql`${table.logoUrl} like 'r2://files/tenants/%'`),
]);

export const tenantDomains = tenantSchema.table(
  "domains",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t
      .uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    host: t.text().notNull(),
    isPrimary: t.boolean().notNull().default(false),
    verifiedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  table => [
    uniqueIndex("tenant_domains_host_unique").on(table.host),
  ],
);

export type Tenant = typeof tenants.$inferSelect;
export type TenantDomain = typeof tenantDomains.$inferSelect;
