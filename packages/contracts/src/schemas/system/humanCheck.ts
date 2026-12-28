import { z } from "zod";

/** The public forms with a human check. A token made for one form is refused by the others. */
export const humanCheckActionSchema = z.enum([
  "signup",
  "forgot-password",
  "application",
  "school-request",
]);
export type HumanCheckAction = z.infer<typeof humanCheckActionSchema>;

/** Cloudflare Turnstile's answer about a token. */
export const turnstileAnswerSchema = z.object({
  success: z.boolean(),
  /** The page's address where the check was solved. */
  hostname: z.string().optional(),
  /** The form it was solved for. Cloudflare's test keys leave it out. */
  action: z.string().optional(),
});
