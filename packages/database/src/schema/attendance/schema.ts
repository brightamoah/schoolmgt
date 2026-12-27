import { snakeCase } from "drizzle-orm/pg-core";

/**
 * Class registers and attendance marks. The service catalogue assigns these to a future
 * attendance-service (data schema `attendance`); until it exists academic-service serves them under
 * `/internal/v1/attendance/**`, so the tables already live in their own schema and can move without
 * a rename. `institution_id` refers to tenant-service rows by value only.
 */
export const attendanceSchema = snakeCase.schema("attendance");

/**
 * A learner's mark in one register. Reporting groups them into attended (`present`, `late`,
 * `remote`), authorised absence (`excused`, `sick`, `suspended`), unauthorised absence (`absent`)
 * and not counted (`not_expected`, for example on an approved exeat or before the learner joined).
 */
export const attendanceStatusEnum = attendanceSchema.enum("attendance_status", [
  "present",
  "late",
  "absent",
  "excused",
  "sick",
  "suspended",
  "remote",
  "not_expected",
]);

/** Why a learner was away or late, for follow-up and reports. */
export const absenceReasonEnum = attendanceSchema.enum("absence_reason", [
  "illness",
  "medical_appointment",
  "family",
  "bereavement",
  "religious",
  "transport",
  "weather",
  "school_activity",
  "unknown",
  "other",
]);

/**
 * Which register of the day: `daily` for one register a day, `morning` and `afternoon` for schools
 * that mark twice a day (common in Ghanaian basic schools).
 */
export const registerSessionEnum = attendanceSchema.enum("register_session", ["daily", "morning", "afternoon"]);

/** `draft` registers are being taken; `submitted` registers count in reports. */
export const registerStatusEnum = attendanceSchema.enum("register_status", ["draft", "submitted"]);

/** What became of a guardian's request to excuse an absence. */
export const absenceRequestStatusEnum = attendanceSchema.enum("absence_request_status", [
  "pending",
  "approved",
  "declined",
  "withdrawn",
]);

/** How many registers a school takes each day. */
export const registersPerDayEnum = attendanceSchema.enum("registers_per_day", ["once", "twice"]);
