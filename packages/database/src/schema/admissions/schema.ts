import { snakeCase } from "drizzle-orm/pg-core";

/**
 * Admissions: intakes, applications and their decisions. Served by academic-service until a
 * dedicated admissions-service exists. An accepted application becomes a learner.
 */
export const admissionsSchema = snakeCase.schema("admissions");

export const intakeStatusEnum = admissionsSchema.enum("intake_status", ["draft", "open", "closed"]);

export const applicationStatusEnum = admissionsSchema.enum("application_status", [
  "submitted",
  "under_review",
  "waitlisted",
  "offered",
  "accepted",
  "declined",
  "rejected",
  "withdrawn",
  "enrolled",
]);

export const applicationSourceEnum = admissionsSchema.enum("application_source", ["online", "staff"]);
