import { z } from "zod";
import { levelTermSchema } from "../academic/systems";
import { apiEnvelopeSchema, institutionScopeSchema, isoDateSchema, optionalTextSchema, tenantScopeSchema, uuidV7Schema } from "../common";

/** Mirrors `admissions.intake_status`. */
export const intakeStatusSchema = z.enum(["draft", "open", "closed"]);
export type IntakeStatus = z.infer<typeof intakeStatusSchema>;

export const intakeLevelSchema = z.object({
  level_id: uuidV7Schema,
  level_name: z.string(),
  /** Null means no limit. */
  seats: z.number().int().positive().nullable(),
  /** Offers made and not turned down, including enrolled learners. */
  taken: z.number().int().nonnegative(),
});

export const intakeSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  year_name: z.string(),
  name: z.string(),
  status: intakeStatusSchema,
  opens_on: isoDateSchema,
  closes_on: isoDateSchema,
  instructions: z.string().nullable(),
  levels: z.array(intakeLevelSchema),
  application_count: z.number().int().nonnegative(),
});
export type Intake = z.infer<typeof intakeSchema>;
export const intakeListResponseSchema = apiEnvelopeSchema(z.array(intakeSchema));
export const intakeResponseSchema = apiEnvelopeSchema(intakeSchema);

/** Whether families can apply today (in the school's time zone). */
export function acceptsApplications(
  intake: { status: IntakeStatus; opens_on: string; closes_on: string },
  today: string,
): boolean {
  return intake.status === "open" && intake.opens_on <= today && today <= intake.closes_on;
}

export const intakeListQuerySchema = z.object({ institution_id: uuidV7Schema });
export const intakeListWithTenantQuerySchema = institutionScopeSchema;
export const openIntakesQuerySchema = tenantScopeSchema;

const intakeFields = {
  institution_id: uuidV7Schema,
  academic_year_id: uuidV7Schema,
  name: z.string().trim().min(2).max(80),
  status: intakeStatusSchema,
  opens_on: isoDateSchema,
  closes_on: isoDateSchema,
  instructions: optionalTextSchema(2000),
  levels: z
    .array(z.object({
      level_id: uuidV7Schema,
      seats: z.number().int().min(1).max(100_000).nullable(),
    }))
    .min(1)
    .max(60),
};
function checkIntake<T extends { opens_on: string; closes_on: string; levels: { level_id: string }[] }>(schema: z.ZodType<T>) {
  return schema
    .refine(value => value.closes_on >= value.opens_on, {
      message: "The closing date must not be before the opening date.",
      path: ["closes_on"],
    })
    .refine(value => new Set(value.levels.map(level => level.level_id)).size === value.levels.length, {
      message: "Each level can be listed once.",
      path: ["levels"],
    });
}
export const saveIntakeRequestSchema = checkIntake(z.object(intakeFields));
export type SaveIntakeRequest = z.output<typeof saveIntakeRequestSchema>;
export const saveIntakeWithTenantRequestSchema = checkIntake(z.object({
  ...intakeFields,
  ...tenantScopeSchema.shape,
}));

/** What the public site shows about an intake that accepts applications. */
export const publicIntakeSchema = z.object({
  id: uuidV7Schema,
  institution_id: uuidV7Schema,
  institution_name: z.string(),
  country: z.string().nullable(),
  /** The school's word for a level: class, form, grade… */
  level_term: levelTermSchema,
  name: z.string(),
  year_name: z.string(),
  closes_on: isoDateSchema,
  instructions: z.string().nullable(),
  levels: z.array(z.object({
    level_id: uuidV7Schema,
    level_name: z.string(),
  })),
});
export type PublicIntake = z.infer<typeof publicIntakeSchema>;
export const publicIntakeListResponseSchema = apiEnvelopeSchema(z.array(publicIntakeSchema));
