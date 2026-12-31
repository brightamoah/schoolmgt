import { z } from "zod";
import { academicYearSchema } from "../academic/calendar";
import { classGroupSchema, courseSchema, educationLevelSchema, programmeSchema } from "../academic/structure";
import { apiEnvelopeSchema, uuidV7Schema } from "../common";
import { membershipRoleSchema } from "../identity/membership";
import { houseSchema } from "../student/houses";
import { institutionSchema } from "../tenant/institutions";

/** Without a school, only the staff of the tenant are known: that is where a new school starts. */
export const setupRecordsQuerySchema = z.object({
  institution_id: uuidV7Schema.optional(),
});

/** Everything a setup file is compared with. Lists the person may not see are empty. */
export const setupRecordsSchema = z.object({
  institution: institutionSchema.nullable(),
  years: z.array(academicYearSchema),
  levels: z.array(educationLevelSchema),
  programmes: z.array(programmeSchema),
  courses: z.array(courseSchema),
  classes: z.array(classGroupSchema),
  houses: z.array(houseSchema),
  /** Members and open invitations. */
  staff: z.array(z.object({
    email: z.email(),
    name: z.string(),
    role: membershipRoleSchema,
    institution_ids: z.array(uuidV7Schema),
  })),
});
export type SetupRecords = z.infer<typeof setupRecordsSchema>;

export const setupRecordsResponseSchema = apiEnvelopeSchema(setupRecordsSchema);
export type SetupRecordsResponse = z.infer<typeof setupRecordsResponseSchema>;
