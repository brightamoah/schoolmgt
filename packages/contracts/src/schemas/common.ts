import { z } from "zod";

export const uuidV7Schema = z.uuid({ version: "v7" });
export const idSchema = uuidV7Schema;

/** Trimmed and lower-cased before validation so " Admin@Example.com " is accepted and stored once. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters.")
  .max(128, "Password must be at most 128 characters.");

export const isoDateSchema = z.iso.date();

export const moneySchema = z.object({
  amount: z.string().regex(/^-?\d+(\.\d{1,4})?$/),
  currency: z.string().length(3),
});

export type Money = z.infer<typeof moneySchema>;

export const appLocaleSchema = z.enum(["en", "fr", "es"]);
export type AppLocale = z.infer<typeof appLocaleSchema>;

export const appUrlSchema = z.url({ protocol: /^https?$/ });

export const okResponseSchema = z.object({
  ok: z.literal(true),
});
export type OkResponse = z.infer<typeof okResponseSchema>;

export function apiEnvelopeSchema<T extends z.ZodType>(data: T) {
  return z.object({
    data,
    meta: z
      .object({
        trace_id: z.string().optional(),
      })
      .optional(),
  });
}
