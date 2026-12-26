import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/** What happens to a learner at the end of a year; mirrors how their old enrolment is closed. */
export const yearMoveOutcomeSchema = z.enum(["promoted", "repeated", "graduated"]);
export type YearMoveOutcome = z.infer<typeof yearMoveOutcomeSchema>;

const overviewFields = {
  from_year_id: uuidV7Schema,
  to_year_id: uuidV7Schema,
};
export const yearMoveQuerySchema = z.object({ institution_id: uuidV7Schema, ...overviewFields });
export const yearMoveWithTenantQuerySchema = z.object({
  ...institutionScopeSchema.shape,
  ...overviewFields,
  today: isoDateSchema,
});

const countSchema = z.number().int().nonnegative();

export const yearMoveOverviewSchema = z.object({
  /** The last school day of the year learners leave. */
  last_day: isoDateSchema,
  /** Learners can move once that day has passed or the year is closed. */
  ready: z.boolean(),
  classes: z.array(z.object({
    class_group_id: uuidV7Schema,
    remaining: countSchema,
    promoted: countSchema,
    repeated: countSchema,
    graduated: countSchema,
  })),
  /** Learners already in each class of the new year. */
  targets: z.array(z.object({
    class_group_id: uuidV7Schema,
    enrolled: countSchema,
  })),
});
export type YearMoveOverview = z.infer<typeof yearMoveOverviewSchema>;
export const yearMoveOverviewResponseSchema = apiEnvelopeSchema(yearMoveOverviewSchema);

export const yearMoveDecisionSchema = z
  .object({
    learner_id: uuidV7Schema,
    outcome: yearMoveOutcomeSchema,
    /** The class in the new year; null for learners who graduate. */
    class_group_id: uuidV7Schema.nullable(),
  })
  .refine(value => (value.outcome === "graduated") === (value.class_group_id === null), {
    message: "Choose a class for everyone who stays.",
    path: ["class_group_id"],
  });
export type YearMoveDecision = z.infer<typeof yearMoveDecisionSchema>;

const moveFields = {
  institution_id: uuidV7Schema,
  /** The class they leave. */
  class_group_id: uuidV7Schema,
  to_year_id: uuidV7Schema,
  decisions: z
    .array(yearMoveDecisionSchema)
    .min(1)
    .max(300)
    .refine(items => new Set(items.map(item => item.learner_id)).size === items.length, {
      message: "Decide once for each learner.",
    }),
  override_capacity: z.boolean().default(false),
};
/** Moves one class to the next year: every decision is saved, or none. */
export const moveYearRequestSchema = z.object(moveFields);
export type MoveYearInput = z.input<typeof moveYearRequestSchema>;
export const moveYearWithTenantRequestSchema = z.object({
  ...tenantScopeSchema.shape,
  ...moveFields,
  today: isoDateSchema,
});

export const moveYearResponseSchema = apiEnvelopeSchema(z.object({
  class_name: z.string(),
  promoted: countSchema,
  repeated: countSchema,
  graduated: countSchema,
}));
export type MoveYearResponse = z.infer<typeof moveYearResponseSchema>;
