import { sql } from "drizzle-orm";
import { uniqueIndex } from "drizzle-orm/pg-core";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { studentSchema } from "./schema";

/** A boarding or sports house (Aggrey House, Red House) that learners belong to. */
export const houses = studentSchema.table(
  "houses",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    code: t.text().notNull(),
    name: t.text().notNull(),
    isActive: t.boolean().notNull().default(true),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("student_houses_institution_code_unique").on(table.tenantId, table.institutionId, table.code),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

export type House = typeof houses.$inferSelect;
