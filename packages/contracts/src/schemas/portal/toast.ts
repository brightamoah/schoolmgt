import { z } from "zod";

/** What a toast tells the person; the portal picks its colour and icon from this. */
export const serverToastKindSchema = z.enum([
  "success",
  "deleted",
  "warning",
  "failed",
]);
export type ServerToastKind = z.infer<typeof serverToastKindSchema>;

/**
 * Written by the portal server in the reader's language. It comes as `toast` beside the `data` of a
 * change, and inside the `data` of an error.
 */
export const serverToastSchema = z.object({
  kind: serverToastKindSchema,
  title: z.string().min(1),
  description: z.string().min(1),
});
export type ServerToast = z.infer<typeof serverToastSchema>;

export const withServerToastSchema = z.object({ toast: serverToastSchema });

/** Details a service sends with an error: names, ISO dates, or lists of names and record kinds. */
export const failureParamsSchema = z.object({
  data: z.object({
    params: z.record(z.string(), z.union([
      z.string().max(200),
      z.array(z.string().max(200)).max(50),
    ])),
  }),
});
export type FailureParams = z.infer<typeof failureParamsSchema>["data"]["params"];

/** What an error carries when the input itself was refused by a schema. */
export const refusedInputSchema = z.object({
  issues: z.array(z.object({
    message: z.string(),
  })),
});
