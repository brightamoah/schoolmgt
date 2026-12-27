import { z } from "zod";

/** Cloudflare Turnstile's answer about a token. */
export const turnstileAnswerSchema = z.object({
  success: z.boolean(),
  /** The page's address where the check was solved. */
  hostname: z.string().optional(),
});
