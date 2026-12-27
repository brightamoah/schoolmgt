import { z } from "zod";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";

/** What someone typed to find a school: its short name, its address or its ID. */
export const schoolSearchQuerySchema = z.object({
  school: z.string().trim().min(1).max(500),
});

/** Where a school is found. */
export const schoolAddressSchema = z.object({
  name: z.string().min(1),
  host: z.string().min(1),
});

export type SchoolAddress = z.infer<typeof schoolAddressSchema>;

export const schoolAddressEnvelopeSchema = apiEnvelopeSchema(schoolAddressSchema);

/** The same for the browser, with the address ready to open. */
export const schoolLinkResponseSchema = apiEnvelopeSchema(z.object({
  name: z.string().min(1),
  url: z.url(),
}));

export type SchoolLinkResponse = z.infer<typeof schoolLinkResponseSchema>;

export type SchoolLookup = { id: string } | { host: string } | { slug: string };

/** Tells an ID, an address (also a whole link) and a short name apart. */
export function readSchoolLookup(typed: string): SchoolLookup {
  const value = typed
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#:].*$/, "")
    .replace(/\.$/, "");

  if (uuidV7Schema.safeParse(value).success) return { id: value };
  return value.includes(".")
    ? { host: value }
    : { slug: value };
}
