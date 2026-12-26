import { z } from "zod";
import { apiEnvelopeSchema, optionalTextSchema, uuidV7Schema } from "../common";
import { accountSessionSchema } from "./account";

/** A post in the organogram, with the people who hold it now. */
export const positionSchema = z.object({
  id: uuidV7Schema,
  /** Null serves every school of the tenant. */
  institution_id: uuidV7Schema.nullable(),
  title: z.string(),
  department: z.string().nullable(),
  parent_id: uuidV7Schema.nullable(),
  sequence: z.number().int(),
  holders: z.array(z.object({
    user_id: uuidV7Schema,
    name: z.string(),
  })),
});
export type Position = z.infer<typeof positionSchema>;

export const positionListResponseSchema = apiEnvelopeSchema(z.array(positionSchema));
export type PositionListResponse = z.infer<typeof positionListResponseSchema>;
export const positionResponseSchema = apiEnvelopeSchema(positionSchema);

const nullableId = uuidV7Schema.nullish().transform(value => value ?? null);

export const positionInputSchema = z.object({
  title: z.string().trim().min(2).max(120),
  department: optionalTextSchema(80),
  institution_id: nullableId,
  parent_id: nullableId,
  holder_ids: z.array(uuidV7Schema).max(50).transform(ids => [
    ...new Set(ids),
  ]),
});
export type PositionInput = z.infer<typeof positionInputSchema>;
export const positionWithSessionInputSchema = positionInputSchema.extend(accountSessionSchema.shape);

/** Puts a position under another one, or at the top with `null`, last among its new siblings. */
export const movePositionRequestSchema = z.object({
  parent_id: uuidV7Schema.nullable(),
});
export const movePositionWithSessionRequestSchema = movePositionRequestSchema.extend(accountSessionSchema.shape);

/** Starter chart: titles arrive translated; `parent` is the index of an earlier entry. */
export const starterPositionsRequestSchema = z.object({
  positions: z.array(z.object({
    title: z.string().trim().min(2).max(120),
    parent: z.number().int().nonnegative().nullable(),
  })).min(1).max(30),
}).refine(
  input => input.positions.every((item, index) => item.parent === null || item.parent < index),
  "A parent must come before its children.",
);
export const starterPositionsWithSessionRequestSchema = starterPositionsRequestSchema.safeExtend(accountSessionSchema.shape);

/** True when moving `id` under `parentId` would make a position report to itself. */
export function createsCycle(
  items: readonly { id: string; parent_id: string | null }[],
  id: string,
  parentId: string | null,
): boolean {
  const parents = new Map(items.map(item => [item.id, item.parent_id]));
  const seen = new Set<string>();
  let current = parentId;
  while (current && !seen.has(current)) {
    if (current === id) return true;
    seen.add(current);
    current = parents.get(current) ?? null;
  }
  return false;
}
