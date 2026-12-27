import { snakeCase } from "drizzle-orm/pg-core";

/** What the school tells its people. Served by academic-service. */
export const communicationSchema = snakeCase.schema("communication");

/** `everyone` is staff and families. */
export const announcementAudienceEnum = communicationSchema.enum("announcement_audience", [
  "everyone",
  "families",
  "staff",
]);
