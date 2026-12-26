import { snakeCase } from "drizzle-orm/pg-core";

/** The school day, weekly timetables and dated activities. Served by academic-service. */
export const schedulingSchema = snakeCase.schema("scheduling");

export const slotKindEnum = schedulingSchema.enum("slot_kind", ["lesson", "break", "assembly"]);

export const activityCategoryEnum = schedulingSchema.enum("activity_category", [
  "holiday",
  "exam",
  "meeting",
  "sports",
  "trip",
  "club",
  "deadline",
  "other",
]);

/** `staff` hides an activity from families. */
export const activityAudienceEnum = schedulingSchema.enum("activity_audience", ["everyone", "staff"]);
