import { sql } from "drizzle-orm";
import { snakeCase, uniqueIndex } from "drizzle-orm/pg-core";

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

export const tenants = tenantSchema.table("tenants", t => ({
  id: t.uuid().primaryKey().default(sql`uuidv7()`),
  slug: t.text().notNull().unique(),
  name: t.text().notNull(),
  status: tenantStatusEnum().notNull().default("active"),
  selfSignupEnabled: t.boolean().notNull().default(false),
  defaultLocale: localeEnum().notNull().default("en"),
  timezone: t.text().notNull().default("UTC"),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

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
