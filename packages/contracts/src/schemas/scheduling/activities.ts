import { z } from "zod";
import { addDays, daysBetween } from "../attendance/rules";
import {
  apiEnvelopeSchema,
  institutionScopeSchema,
  isoDateSchema,
  optionalTextSchema,
  uuidV7Schema,
} from "../common";
import { clockTimeSchema } from "./rules";

export const activityCategorySchema = z.enum([
  "holiday",
  "exam",
  "meeting",
  "sports",
  "trip",
  "club",
  "deadline",
  "other",
]);
export type ActivityCategory = z.infer<typeof activityCategorySchema>;

export const activityAudienceSchema = z.enum(["everyone", "staff"]);
export type ActivityAudience = z.infer<typeof activityAudienceSchema>;

export const activitySchema = z.object({
  id: uuidV7Schema,
  title: z.string(),
  description: z.string().nullable(),
  category: activityCategorySchema,
  audience: activityAudienceSchema,
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  starts_at: clockTimeSchema.nullable(),
  ends_at: clockTimeSchema.nullable(),
  location: z.string().nullable(),
  class_group_id: uuidV7Schema.nullable(),
  class_name: z.string().nullable(),
  repeat_until: isoDateSchema.nullable(),
});
export type Activity = z.infer<typeof activitySchema>;

/** A holiday of the whole school: there are no lessons that day. */
export function isSchoolHoliday(activity: Pick<Activity, "category" | "class_group_id">): boolean {
  return activity.category === "holiday" && !activity.class_group_id;
}

export const activityListResponseSchema = apiEnvelopeSchema(z.array(activitySchema));
export const activityResponseSchema = apiEnvelopeSchema(activitySchema);

/** At most about a school term, so one request stays small. */
const MAX_RANGE_DAYS = 100;

const rangeFields = { from: isoDateSchema, to: isoDateSchema };
function checkRange(input: { from: string; to: string }, ctx: z.RefinementCtx) {
  const days = daysBetween(input.from, input.to);
  if (days < 0 || days > MAX_RANGE_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["to"],
      message: "The date range is not valid.",
    });
  }
}

export const activityListQuerySchema = z
  .object({ institution_id: uuidV7Schema, ...rangeFields })
  .superRefine(checkRange);
export const activityListWithTenantQuerySchema = z
  .object({
    ...institutionScopeSchema.shape,
    ...rangeFields,
  })
  .superRefine(checkRange);

const activityFields = {
  title: z.string().trim().min(2).max(140),
  description: optionalTextSchema(1000),
  category: activityCategorySchema,
  audience: activityAudienceSchema,
  starts_on: isoDateSchema,
  ends_on: isoDateSchema,
  starts_at: clockTimeSchema.nullish().transform(value => value ?? null),
  ends_at: clockTimeSchema.nullish().transform(value => value ?? null),
  location: optionalTextSchema(140),
  class_group_id: uuidV7Schema.nullish().transform(value => value ?? null),
  repeat_until: isoDateSchema.nullish().transform(value => value ?? null),
};

type ActivityDates = {
  starts_on: string;
  ends_on: string;
  starts_at: string | null;
  ends_at: string | null;
  repeat_until: string | null;
};

function checkActivity(input: ActivityDates, ctx: z.RefinementCtx) {
  const add = (path: string, message: string) => ctx.addIssue({
    code: "custom",
    path: [path],
    message,
  });
  if (input.ends_on < input.starts_on) add("ends_on", "The end is before the start.");
  if ((input.starts_at === null) !== (input.ends_at === null)) add("ends_at", "Give both times or neither.");
  const sameDay = input.starts_on === input.ends_on;
  if (sameDay && input.starts_at && input.ends_at && input.ends_at <= input.starts_at) {
    add("ends_at", "The end is before the start.");
  }
  if (input.repeat_until) {
    if (input.repeat_until <= input.ends_on) add("repeat_until", "Repeating must end after the first time.");
    if (input.repeat_until > addDays(input.starts_on, 400)) add("repeat_until", "Repeat for at most a school year.");
    if (daysBetween(input.starts_on, input.ends_on) > 6) add("repeat_until", "Only activities of a week or less can repeat.");
  }
}

export const activityInputSchema = z
  .object({ institution_id: uuidV7Schema, ...activityFields })
  .superRefine(checkActivity);
export type ActivityInput = z.infer<typeof activityInputSchema>;
export const activityWithTenantInputSchema = z
  .object({
    ...institutionScopeSchema.shape,
    ...activityFields,
    actor_user_id: uuidV7Schema,
  })
  .superRefine(checkActivity);
