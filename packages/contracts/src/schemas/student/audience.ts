import { z } from "zod";
import { tenantScopeSchema, uuidV7Schema } from "../common";

/** Learners one bulk job covers at most, so it finishes within one request. */
export const MAX_AUDIENCE_LEARNERS = 5000;

/** Who a bulk job is for. `ids` are levels, classes or learners, depending on the scope. */
export const learnerAudienceSchema = z.object({
  scope: z.enum([
    "school",
    "levels",
    "classes",
    "learners",
  ]),
  ids: z.array(uuidV7Schema).max(1000).default([]).transform(ids => [
    ...new Set(ids),
  ]),
  residency: z.enum(["all", "day", "boarding"]).default("all"),
  /** Left out by hand after looking at the preview. */
  excluded_ids: z.array(uuidV7Schema).max(1000).default([]),
}).refine(value => value.scope === "school" || value.ids.length > 0, {
  message: "Choose at least one.",
  path: ["ids"],
});
export type LearnerAudience = z.infer<typeof learnerAudienceSchema>;
export type LearnerAudienceInput = z.input<typeof learnerAudienceSchema>;
export type AudienceScope = LearnerAudience["scope"];

/** Ids in an address, separated by commas; few enough for any browser and server. */
export const idListSchema = z.string()
  .transform(value => [
    ...new Set(value.split(",").filter(Boolean)),
  ])
  .pipe(z.array(uuidV7Schema).max(100));

const audienceQueryFields = {
  institution_id: uuidV7Schema,
  scope: z.enum([
    "school",
    "levels",
    "classes",
    "learners",
  ]),
  ids: idListSchema.optional(),
  residency: z.enum(["all", "day", "boarding"]).default("all"),
  page: z.coerce.number().int().positive().max(10_000).default(1),
};
const hasIds = {
  check: (query: { scope: AudienceScope; ids?: string[] | undefined }) => query.scope === "school" || (query.ids?.length ?? 0) > 0,
  params: {
    message: "Choose at least one.",
    path: ["ids"],
  },
};

/** The same choice as `learnerAudienceSchema`, for pages and reads: an address people can reload. */
export const audienceQuerySchema = z.object(audienceQueryFields).refine(hasIds.check, hasIds.params);
export const audienceWithTenantQuerySchema = z
  .object({
    ...audienceQueryFields,
    ...tenantScopeSchema.shape,
  })
  .refine(hasIds.check, hasIds.params);
export type AudienceWithTenantQuery = z.infer<typeof audienceWithTenantQuerySchema>;
