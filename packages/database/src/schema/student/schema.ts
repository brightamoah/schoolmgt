import { snakeCase } from "drizzle-orm/pg-core";

/**
 * Learner records, guardians and enrolment. The service catalogue assigns these to a future
 * student-service (data schema `student`); until that service exists they are served by
 * academic-service, so the tables already live in their own schema and can move without a rename.
 * `institution_id` refers to tenant-service rows by value only.
 */
export const studentSchema = snakeCase.schema("student");

export const learnerSexEnum = studentSchema.enum("learner_sex", ["female", "male"]);

/** Where a learner is in their life at the school. Leaving statuses end the active enrolment. */
export const learnerStatusEnum = studentSchema.enum("learner_status", [
  "active",
  "suspended",
  "graduated",
  "transferred",
  "withdrawn",
  "deceased",
]);

export const residencyEnum = studentSchema.enum("residency", ["day", "boarding"]);

export const guardianRelationshipEnum = studentSchema.enum("guardian_relationship", [
  "mother",
  "father",
  "guardian",
  "grandparent",
  "sibling",
  "aunt_uncle",
  "sponsor",
  "other",
]);

/** `moved` closes an enrolment when the learner changes class within the same year. */
export const enrolmentStatusEnum = studentSchema.enum("enrolment_status", [
  "active",
  "completed",
  "promoted",
  "repeated",
  "moved",
  "transferred",
  "withdrawn",
]);
