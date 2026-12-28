import { z } from "zod";

/** The parts of a Cloudflare Access token that the portal reads. */
export const accessTokenHeaderSchema = z.object({
  alg: z.literal("RS256"),
  kid: z.string().min(1),
});
export const accessTokenClaimsSchema = z.object({
  iss: z.string(),
  aud: z.union([
    z.string(),
    z.array(z.string()),
  ]),
  exp: z.number(),
  nbf: z.number().optional(),
});

/** Answer of `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs`. */
export const accessKeysSchema = z.object({
  keys: z.array(z.object({
    kid: z.string(),
    kty: z.literal("RSA"),
    n: z.string(),
    e: z.string(),
  })),
});
export type AccessKeys = z.infer<typeof accessKeysSchema>;
