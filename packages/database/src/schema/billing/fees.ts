import { sql } from "drizzle-orm";
import { check, index, uniqueIndex } from "drizzle-orm/pg-core";
import { academicPeriods, academicYears } from "../academic/calendar";
import { educationLevels } from "../academic/structure";
import { schoolScopePolicy, tenantIsolationPolicy } from "../shared/tenantIsolation";
import { billingSchema, feeAudienceEnum, feeCategoryEnum } from "./schema";

/** What a group of learners pays for a term or a year. */
export const feeStructures = billingSchema.table(
  "fee_structures",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    institutionId: t.uuid().notNull(),
    academicYearId: t.uuid().notNull().references(() => academicYears.id, { onDelete: "restrict" }),
    /** Null for fees that cover the whole year. */
    academicPeriodId: t.uuid().references(() => academicPeriods.id, { onDelete: "restrict" }),
    name: t.text().notNull(),
    currency: t.text().notNull(),
    dueOn: t.date().notNull(),
    createdBy: t.uuid().notNull(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  table => [
    uniqueIndex("billing_fee_structures_name_unique").on(table.tenantId, table.academicYearId, sql`lower(${table.name})`),
    index("billing_fee_structures_institution_idx").on(table.tenantId, table.institutionId, table.academicYearId),
    check("billing_fee_structures_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    tenantIsolationPolicy(table.tenantId),
    schoolScopePolicy(table.institutionId),
  ],
);

/** Levels a fee structure applies to. None means every level. */
export const feeStructureLevels = billingSchema.table(
  "fee_structure_levels",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    feeStructureId: t.uuid().notNull().references(() => feeStructures.id, { onDelete: "cascade" }),
    levelId: t.uuid().notNull().references(() => educationLevels.id, { onDelete: "restrict" }),
  }),
  table => [
    uniqueIndex("billing_fee_structure_levels_unique").on(table.tenantId, table.feeStructureId, table.levelId),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export const feeLines = billingSchema.table(
  "fee_lines",
  t => ({
    id: t.uuid().primaryKey().default(sql`uuidv7()`),
    tenantId: t.uuid().notNull(),
    feeStructureId: t.uuid().notNull().references(() => feeStructures.id, { onDelete: "cascade" }),
    category: feeCategoryEnum().notNull(),
    description: t.text().notNull(),
    audience: feeAudienceEnum().notNull().default("all"),
    amountMinor: t.bigint({ mode: "number" }).notNull(),
    sequence: t.smallint().notNull(),
  }),
  table => [
    index("billing_fee_lines_structure_idx").on(table.tenantId, table.feeStructureId),
    check("billing_fee_lines_amount_check", sql`${table.amountMinor} > 0`),
    tenantIsolationPolicy(table.tenantId),
  ],
);

export type FeeStructure = typeof feeStructures.$inferSelect;
export type FeeLine = typeof feeLines.$inferSelect;
