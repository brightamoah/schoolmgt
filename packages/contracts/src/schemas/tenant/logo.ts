import { z } from "zod";
import { apiEnvelopeSchema } from "../common";
import { imageContentTypeSchema, imageRefSchema } from "../system/files";

export const LOGO_MAX_BYTES = 256 * 1024;

export const logoContentTypeSchema = imageContentTypeSchema;
export type LogoContentType = z.infer<typeof logoContentTypeSchema>;

/**
 * Where a logo lives in the private bucket. This is all the database stores. It is a reference, not
 * a web address: the bucket has no public URL, and it must never be sent to a browser.
 */
export const logoRefSchema = imageRefSchema("branding");

export const logoRefResponseSchema = apiEnvelopeSchema(z.object({
  logo_ref: logoRefSchema.nullable(),
}));
export type LogoRefResponse = z.infer<typeof logoRefResponseSchema>;

/** `v` only refreshes browser caches; `w` (time window) and `s` (signature) grant access. */
export const logoLinkQuerySchema = z.object({
  v: z.string().max(16).optional(),
  w: z.coerce.number().int().nonnegative().optional(),
  s: z.string().regex(/^[0-9a-f]{64}$/).optional(),
});
export type LogoLinkQuery = z.infer<typeof logoLinkQuerySchema>;
