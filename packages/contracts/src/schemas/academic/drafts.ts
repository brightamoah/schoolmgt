import { z } from "zod";
import { catalogCodeSchema, optionalTextSchema } from "../common";
import { educationStageSchema } from "./systems";

const optionalAge = z.number().int().min(0).max(99).nullish().transform(value => value ?? null);

/** A level the admin confirmed from the suggestions (or typed), ready to be created. */
export const levelDraftSchema = z
  .object({
    stage: educationStageSchema.nullish().transform(value => value ?? null),
    code: catalogCodeSchema,
    name: z.string().trim().min(1).max(80),
    age_from: optionalAge,
    age_to: optionalAge,
    external_exam: optionalTextSchema(60),
  })
  .refine(
    value => value.age_from === null || value.age_to === null || value.age_to >= value.age_from,
    {
      message: "The upper age must not be below the lower age.",
      path: ["age_to"],
    },
  );

export type LevelDraftInput = z.infer<typeof levelDraftSchema>;

/** A programme the admin confirmed from the suggestions, ready to be created. */
export const programmeDraftSchema = z.object({
  code: catalogCodeSchema,
  name: z.string().trim().min(2).max(160),
  award: optionalTextSchema(80),
});

export type ProgrammeDraftInput = z.infer<typeof programmeDraftSchema>;

/** Codes must be unique within one request, case-insensitively (they are upper-cased anyway). */
export function uniqueCodes(items: Array<{ code: string }>): boolean {
  return new Set(items.map(item => item.code)).size === items.length;
}

/** How many entries one "add" form can save together. */
export const MAX_NEW_ITEMS = 50;

/** One or more new entries, saved together: either all of them or none. */
export function newItemsSchema<T extends z.ZodType<{ code: string }>>(item: T) {
  return z.array(item).min(1).max(MAX_NEW_ITEMS).refine(uniqueCodes, {
    message: "Each code may be used once.",
    path: ["code"],
  });
}
