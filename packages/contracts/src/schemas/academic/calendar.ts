import type { CalendarStructure } from "../tenant/institutions";
import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";
import { datesWithin } from "./periodPlan";

/** Mirrors `academic.period_status`. Planned → active → closed; closed is final. */
export const periodStatusSchema = z.enum(["planned", "active", "closed"]);
export type PeriodStatus = z.infer<typeof periodStatusSchema>;

/** Mirrors `academic.period_kind`. */
export const periodKindSchema = z.enum([
  "term",
  "semester",
  "trimester",
  "quarter",
  "block",
  "intake",
  "session",
]);
export type PeriodKind = z.infer<typeof periodKindSchema>;

/** How a new academic year is split by default for each calendar structure; the breaks are vacations. */
export const defaultPeriodPlan: Record<CalendarStructure, { kind: PeriodKind; count: number; breakWeeks: number }> = {
  terms: { kind: "term", count: 3, breakWeeks: 3 },
  semesters: { kind: "semester", count: 2, breakWeeks: 4 },
  trimesters: { kind: "trimester", count: 3, breakWeeks: 2 },
  quarters: { kind: "quarter", count: 4, breakWeeks: 2 },
  blocks: { kind: "block", count: 4, breakWeeks: 1 },
  rolling: { kind: "intake", count: 4, breakWeeks: 1 },
  year_round: { kind: "session", count: 1, breakWeeks: 0 },
};

export const academicPeriodSchema = z.object({
  id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  kind: periodKindSchema,
  name: z.string().min(1),
  sequence: z.number().int().positive(),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  status: periodStatusSchema,
});

export type AcademicPeriod = z.infer<typeof academicPeriodSchema>;

export const academicYearSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  name: z.string().min(1),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  status: periodStatusSchema,
  class_count: z.number().int().nonnegative(),
  periods: z.array(academicPeriodSchema),
});

export type AcademicYear = z.infer<typeof academicYearSchema>;

export const academicYearResponseSchema = apiEnvelopeSchema(academicYearSchema);
export const academicYearListResponseSchema = apiEnvelopeSchema(z.array(academicYearSchema));

export type AcademicYearListResponse = z.infer<typeof academicYearListResponseSchema>;

function endsAfterStart(value: { starts_on: string; ends_on: string }): boolean {
  return value.ends_on > value.starts_on;
}

const endsAfterStartIssue = {
  message: "The end date must be after the start date.",
  path: ["ends_on"],
};

export const academicYearInputSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    starts_on: isoDateSchema,
    ends_on: isoDateSchema,
  })
  .refine(endsAfterStart, endsAfterStartIssue);

export type AcademicYearInput = z.infer<typeof academicYearInputSchema>;

const periodFields = {
  kind: periodKindSchema,
  name: z.string().trim().min(1).max(40),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
};

/** More than any calendar structure needs. */
export const MAX_YEAR_PERIODS = 12;

const newPeriodsSchema = z
  .array(z.object(periodFields).refine(value => value.ends_on >= value.starts_on, endsAfterStartIssue))
  .max(MAX_YEAR_PERIODS)
  .default([]);

type YearWithPeriods = { starts_on: string; ends_on: string; periods?: { starts_on: string; ends_on: string }[] | undefined };

/** The terms sent with a year lie inside it, in order, without overlapping. */
function checkPeriods(value: YearWithPeriods, ctx: z.RefinementCtx) {
  value.periods?.forEach((period, index) => {
    const before = value.periods?.[index - 1];
    if (!datesWithin(period, value) || (before && period.starts_on <= before.ends_on)) {
      ctx.addIssue({
        code: "custom",
        path: ["periods", index],
        message: "The period must lie inside the year, after the one before it.",
      });
    }
  });
}

/** A new year with its periods (for example three terms and the vacations between them). */
export const createAcademicYearRequestSchema = z
  .object({
    institution_id: uuidV7Schema,
    name: z.string().trim().min(2).max(40),
    starts_on: isoDateSchema,
    ends_on: isoDateSchema,
    periods: newPeriodsSchema,
  })
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(checkPeriods);

export type CreateAcademicYearRequest = z.infer<typeof createAcademicYearRequestSchema>;

export const createAcademicYearWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    institution_id: uuidV7Schema,
    name: z.string().trim().min(2).max(40),
    starts_on: isoDateSchema,
    ends_on: isoDateSchema,
    periods: newPeriodsSchema,
  })
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(checkPeriods);

/** A term as the year form sends it: with its id, or without one when it is new. */
const savedPeriodSchema = z
  .object({
    id: uuidV7Schema.optional(),
    ...periodFields,
  })
  .refine(value => value.ends_on >= value.starts_on, endsAfterStartIssue);

const updateYearFields = {
  name: z.string().trim().min(2).max(40),
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  /** Every term of the year, in order; left out, the terms stay as they are. */
  periods: z.array(savedPeriodSchema).max(MAX_YEAR_PERIODS).optional(),
  /** Terms to delete. Named on their own, so a term somebody else just added is never lost. */
  removed_period_ids: z.array(uuidV7Schema).max(MAX_YEAR_PERIODS).default([]),
};

export const updateAcademicYearRequestSchema = z
  .object(updateYearFields)
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(checkPeriods);

export type UpdateAcademicYearRequest = z.input<typeof updateAcademicYearRequestSchema>;

export const updateAcademicYearWithTenantRequestSchema = z
  .object({
    ...tenantScopeSchema.shape,
    ...updateYearFields,
  })
  .refine(endsAfterStart, endsAfterStartIssue)
  .superRefine(checkPeriods);

/** Activating a year closes the institution's previous active year. */
export const academicStatusChangeSchema = z.object({
  status: z.enum(["active", "closed"]),
});

export type AcademicStatusChange = z.infer<typeof academicStatusChangeSchema>;

export const academicStatusChangeWithTenantSchema = academicStatusChangeSchema.extend(tenantScopeSchema.shape);

export const academicPeriodInputSchema = z
  .object({
    ...periodFields,
  })
  .refine(value => value.ends_on >= value.starts_on, endsAfterStartIssue);

export type AcademicPeriodInput = z.infer<typeof academicPeriodInputSchema>;

export const academicPeriodWithTenantInputSchema = z
  .object({
    ...tenantScopeSchema.shape,
    ...periodFields,
  })
  .refine(value => value.ends_on >= value.starts_on, endsAfterStartIssue);

export const academicPeriodParamsSchema = z.object({
  id: uuidV7Schema,
  period_id: uuidV7Schema,
});

/** Query string for institution-scoped lists. */
export const institutionScopeQuerySchema = institutionScopeSchema;
