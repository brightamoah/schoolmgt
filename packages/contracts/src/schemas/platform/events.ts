import { z } from "zod";
import { paginatedSchema, paginationQuerySchema, uuidV7Schema } from "../common";
import { consoleSessionSchema } from "./operators";

/** Mirrors `platform.console_action`. */
export const consoleActionSchema = z.enum([
  "signed_in",
  "sign_in_refused",
  "code_refused",
  "password_set",
  "member_invited",
  "member_role_changed",
  "member_removed",
  "school_created",
  "school_invited",
  "school_modules",
  "school_suspended",
  "school_reopened",
  "request_approved",
  "request_declined",
]);
export type ConsoleAction = z.infer<typeof consoleActionSchema>;

export const consoleEventSchema = z.object({
  id: uuidV7Schema,
  action: consoleActionSchema,
  operator_name: z.string().nullable(),
  subject: z.string().nullable(),
  ip: z.string().nullable(),
  created_at: z.iso.datetime(),
});
export type ConsoleEvent = z.infer<typeof consoleEventSchema>;

export const consoleEventListQuerySchema = paginationQuerySchema;
export const consoleEventListWithSessionQuerySchema = consoleEventListQuerySchema.extend(consoleSessionSchema.shape);
export const consoleEventListResponseSchema = paginatedSchema(consoleEventSchema);
export type ConsoleEventListResponse = z.infer<typeof consoleEventListResponseSchema>;
