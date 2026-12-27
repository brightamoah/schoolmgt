import { z } from "zod";
import { apiEnvelopeSchema } from "../common";

/** Large enough for the longest list; anything bigger belongs in a file. */
export const MAX_DRAFT_BYTES = 200_000;

/** Which form, and for which school, term or class: `courses:<school id>`. */
export const draftParamsSchema = z.object({
  name: z.string().regex(/^[\w:-]{1,200}$/),
});

/** What someone typed and has not saved. Only the form that wrote it knows its shape. */
export const saveDraftRequestSchema = z.object({
  value: z.json().refine(value => JSON.stringify(value).length <= MAX_DRAFT_BYTES, { message: "This draft is too large." }),
  /** When it was typed, so an older copy never replaces a newer one. */
  saved_at: z.number().int().positive(),
});
export type StoredDraft = z.infer<typeof saveDraftRequestSchema>;

export const draftResponseSchema = apiEnvelopeSchema(saveDraftRequestSchema.nullable());
export type DraftResponse = z.infer<typeof draftResponseSchema>;
