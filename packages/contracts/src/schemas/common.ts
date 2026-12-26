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

/** Identifies the tenant on internal service calls. The portal takes it from the resolved host. */
export const tenantScopeSchema = z.object({
  tenant_id: uuidV7Schema,
});

export type TenantScope = z.infer<typeof tenantScopeSchema>;

/** Tenant plus institution, for academic configuration that belongs to one institution. */
export const institutionScopeSchema = tenantScopeSchema.extend({
  institution_id: uuidV7Schema,
});

export type InstitutionScope = z.infer<typeof institutionScopeSchema>;

export const idParamsSchema = z.object({
  id: uuidV7Schema,
});

/**
 * Optional free text: trimmed, and blank becomes `null` so "clear this field" works the same from
 * an empty input and from an explicit `null`.
 */
export function optionalTextSchema(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform(value => (value || null));
}

/** Short, human-typed code such as `AKM-PRI`, `G4-GOLD` or `MATH101`. Stored upper-case. */
export const catalogCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9._-]{0,23}$/, "Use 1–24 letters, digits, dots, dashes or underscores."));

export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    meta: z.object({
      total: z.number().int().nonnegative(),
      page: z.number().int().positive(),
      page_size: z.number().int().positive(),
    }),
  });
}

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().positive().max(10_000).default(1),
  page_size: z.coerce.number().int().positive().max(100).default(25),
});
