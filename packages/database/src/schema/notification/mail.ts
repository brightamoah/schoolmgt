import { sql } from "drizzle-orm";
import { snakeCase, uniqueIndex } from "drizzle-orm/pg-core";
import { tenantIsolationPolicy } from "../shared/tenantIsolation";

export const notificationSchema = snakeCase.schema("notification");

export const mailProviderEnum = notificationSchema.enum("mail_provider", ["smtp"]);

export const mailStatusEnum = notificationSchema.enum("mail_status", ["active", "disabled"]);

/** Keys are `mailPurposeSchema` in contracts, which checks the value before it is saved. */
export type MailSenderOverrides = Partial<
  Record<"account" | "invitation" | "admissions", { from_email: string | null; reply_to: string | null }>
>;

export const mailSettings = notificationSchema.table(
  "mail_settings",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    provider: mailProviderEnum().notNull().default("smtp"),
    status: mailStatusEnum().notNull().default("active"),
    host: t.text().notNull(),
    port: t.integer().notNull(),
    secure: t.boolean().notNull().default(true),
    username: t.text().notNull(),
    passwordCiphertext: t.text().notNull(),
    passwordKeyVersion: t.integer().notNull().default(1),
    fromName: t.text().notNull(),
    fromEmail: t.text().notNull(),
    replyTo: t.text(),
    // Sender addresses per purpose; a missing purpose or address uses the main one above.
    senders: t.jsonb().$type<MailSenderOverrides>().notNull().default({}),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("notification_mail_settings_tenant_unique").on(table.tenantId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type MailSettings = typeof mailSettings.$inferSelect;
