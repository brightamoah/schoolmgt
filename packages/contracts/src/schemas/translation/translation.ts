import { z } from "zod";
import { apiEnvelopeSchema } from "../common";

const localeSchema = z
  .string()
  .regex(
    /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/,
    "Locale must be a valid BCP-47 language tag.",
  );

export const translationRequestSchema = z.object({
  texts: z.array(z.string().min(1).max(5000)).min(1).max(100),
  source_locale: localeSchema.default("en"),
  target_locale: localeSchema,
});

export type TranslationRequest = z.infer<typeof translationRequestSchema>;

export const translationResultSchema = z.object({
  translations: z.array(z.string()),
  detected_language: z.string().optional(),
});

export type TranslationResult = z.infer<typeof translationResultSchema>;

export const translationResponseSchema = apiEnvelopeSchema(translationResultSchema);
