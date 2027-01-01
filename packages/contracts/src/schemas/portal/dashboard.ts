import { z } from "zod";
import { academicSummarySchema } from "../academic/structure";
import { attendanceActorSchema, attendanceDaySchema } from "../attendance/registers";
import { billingSummarySchema } from "../billing/payments";
import { apiEnvelopeSchema, isoDateSchema, uuidV7Schema } from "../common";
import { accountProfileSchema, accountSessionItemSchema } from "../identity/account";
import { invitationSchema } from "../identity/people";
import { mailSettingsViewSchema } from "../notification/mail";
import { learnerCountsSchema } from "../student/learners";
import { tenantSettingsSchema } from "../tenant/settings";
import { birthdaySchema } from "./birthdays";

const isoDate = isoDateSchema;
const flag = z.union([
  z.boolean(),
  z.stringbool(),
]).default(false);

/** Browser query for the dashboard. */
export const dashboardQuerySchema = z.object({
  institution_id: uuidV7Schema.optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

/** Portal → academic-service: every school section of the dashboard in one round trip. */
export const dashboardWithTenantQuerySchema = attendanceActorSchema.partial().extend({
  tenant_id: uuidV7Schema,
  institution_id: uuidV7Schema,
  today: isoDate,
  include_academics: flag,
  include_learners: flag,
  include_attendance: flag,
  include_finance: flag,
  /** Needed with `include_finance`. */
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  /** Days of attendance history to chart, ending today. */
  trend_days: z.coerce.number().int().min(5).max(60).default(14),
});

export type DashboardWithTenantQuery = z.infer<typeof dashboardWithTenantQuerySchema>;

export const levelCountSchema = z.object({
  level_id: uuidV7Schema.nullable(),
  name: z.string().nullable(),
  sequence: z.number().int().nullable(),
  count: z.number().int().nonnegative(),
});

export const learnerBreakdownSchema = learnerCountsSchema.extend({
  /** Active enrolments of the current year per level, in level order. */
  by_level: z.array(levelCountSchema),
  /** Current learners by recorded sex; `unknown` when not recorded. */
  by_sex: z.object({
    female: z.number().int().nonnegative(),
    male: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
  }),
});

export type LearnerBreakdown = z.infer<typeof learnerBreakdownSchema>;

export const attendanceTrendPointSchema = z.object({
  date: isoDate,
  attended: z.number().int().nonnegative(),
  late: z.number().int().nonnegative(),
  authorised: z.number().int().nonnegative(),
  unauthorised: z.number().int().nonnegative(),
  counted: z.number().int().nonnegative(),
  /** Attended over counted, in percent with one decimal; null when nothing was counted. */
  rate: z.number().nullable(),
});

export type AttendanceTrendPoint = z.infer<typeof attendanceTrendPointSchema>;

export const schoolDashboardSchema = z.object({
  academics: academicSummarySchema.nullable(),
  learners: learnerBreakdownSchema.nullable(),
  attendance: z
    .object({
      day: attendanceDaySchema,
      /** Submitted registers per school day, oldest first. */
      trend: z.array(attendanceTrendPointSchema),
    })
    .nullable(),
  finance: billingSummarySchema.nullable(),
});

export type SchoolDashboard = z.infer<typeof schoolDashboardSchema>;

export const schoolDashboardResponseSchema = apiEnvelopeSchema(schoolDashboardSchema);

/** Counts from the identity service the dashboard needs. */
export const peopleSnapshotSchema = z.object({
  staff: z.number().int().nonnegative(),
  guardians: z.number().int().nonnegative(),
  learners: z.number().int().nonnegative(),
  pending_invitations: z.number().int().nonnegative(),
  /** The newest pending invitations, at most four. */
  recent_invitations: z.array(invitationSchema).max(4),
});

export type PeopleSnapshot = z.infer<typeof peopleSnapshotSchema>;

export const peopleSnapshotResponseSchema = apiEnvelopeSchema(peopleSnapshotSchema);

/**
 * The whole dashboard in one response. Each section is null when the user may not see it or its
 * service failed; `failed` names the sections that failed so the page can say so.
 */
export const dashboardSectionSchema = z.enum([
  "school",
  "people",
  "profile",
  "devices",
  "institution",
  "mail",
  "birthdays",
]);

export type DashboardSection = z.infer<typeof dashboardSectionSchema>;

export const dashboardSchema = z.object({
  institution_id: uuidV7Schema.nullable(),
  profile: accountProfileSchema.nullable(),
  devices: z.array(accountSessionItemSchema).nullable(),
  /** Admins only. */
  institution: tenantSettingsSchema.nullable(),
  /** Admins only. */
  mail: mailSettingsViewSchema.nullable(),
  school: schoolDashboardSchema.nullable(),
  people: peopleSnapshotSchema.nullable(),
  /** The next days, today first; null when the person may not see any. */
  birthdays: z.array(birthdaySchema).nullable(),
  failed: z.array(dashboardSectionSchema),
});

export type Dashboard = z.infer<typeof dashboardSchema>;

export const dashboardResponseSchema = apiEnvelopeSchema(dashboardSchema);

export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;

/** One school in the summary of all schools. Its figures are null when they could not be loaded. */
export const schoolFiguresSchema = z.object({
  institution_id: uuidV7Schema,
  name: z.string(),
  code: z.string(),
  currency: z.string().length(3),
  figures: z.object({
    learners: z.number().int().nonnegative(),
    enrolled: z.number().int().nonnegative(),
    classes: z.number().int().nonnegative(),
    /** Learners on the registers taken today, and how many of them came. */
    expected: z.number().int().nonnegative(),
    attended: z.number().int().nonnegative(),
    registers: z.number().int().nonnegative(),
    submitted: z.number().int().nonnegative(),
    billed_minor: z.number().int(),
    collected_minor: z.number().int(),
    owed_minor: z.number().int(),
  }).nullable(),
});
export type SchoolFigures = z.infer<typeof schoolFiguresSchema>;
export type AllSchoolsResponse = { data: SchoolFigures[] };
