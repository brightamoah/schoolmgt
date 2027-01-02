import { z } from "zod";
import {
  apiEnvelopeSchema,
  isoDateSchema,
  paginatedSchema,
  paginationQuerySchema,
  tenantScopeSchema,
  uuidV7Schema,
} from "../common";
import { accountSessionSchema } from "../identity/account";

/** Mirrors `audit.area`. */
export const auditAreaSchema = z.enum([
  "account",
  "settings",
  "people",
  "academics",
  "schedule",
  "learners",
  "attendance",
  "assessment",
  "admissions",
  "finance",
]);
export type AuditArea = z.infer<typeof auditAreaSchema>;

/**
 * Everything the audit log records, named after the portal route that does it (see
 * `auditActionKey`). A portal test fails when a changing route is in neither this list nor
 * `auditSkipped`, and when a label (`audit.actions.*`) is missing.
 */
export const auditActionSchema = z.enum([
  "academics_classes_copy_post",
  "academics_classes_delete",
  "academics_classes_post",
  "academics_classes_put",
  "academics_classes_teachers_put",
  "academics_courses_delete",
  "academics_courses_post",
  "academics_courses_put",
  "academics_levels_delete",
  "academics_levels_post",
  "academics_levels_put",
  "academics_levels_reorder_post",
  "academics_levels_template_post",
  "academics_teachers_delete",
  "academics_teachers_post",
  "academics_teachers_put",
  "academics_programmes_delete",
  "academics_programmes_post",
  "academics_programmes_put",
  "academics_programmes_template_post",
  "academics_years_delete",
  "academics_years_periods_delete",
  "academics_years_periods_post",
  "academics_years_periods_put",
  "academics_years_periods_status_post",
  "academics_years_post",
  "academics_years_put",
  "academics_years_status_post",
  "account_profile_put",
  "account_sessions_delete",
  "account_two_factor_confirm_post",
  "account_two_factor_disable_post",
  "account_two_factor_recovery_codes_post",
  "admin_institution_put",
  "admin_institutions_campuses_post",
  "admin_institutions_campuses_put",
  "admin_institutions_modules_put",
  "admin_institutions_post",
  "admin_institutions_put",
  "admin_logo_delete",
  "admin_logo_put",
  "admin_mail_messages_retry_post",
  "admin_mail_settings_put",
  "admin_mail_settings_senders_put",
  "admin_mail_settings_test_post",
  "admin_numbering_put",
  "admissions_applications_post",
  "admissions_respond_post",
  "announcements_delete",
  "announcements_email_post",
  "announcements_post",
  "announcements_put",
  "applications_decide_post",
  "applications_enrol_post",
  "applications_intakes_delete",
  "applications_intakes_post",
  "applications_intakes_put",
  "applications_post",
  "assessment_assessments_delete",
  "assessment_assessments_post",
  "assessment_assessments_put",
  "assessment_assessments_sheet_put",
  "assessment_components_put",
  "assessment_level_schemes_put",
  "assessment_reports_remarks_put",
  "assessment_results_publish_post",
  "assessment_results_reopen_post",
  "assessment_report_design_put",
  "assessment_schemes_delete",
  "assessment_schemes_post",
  "assessment_schemes_put",
  "assessment_settings_put",
  "attendance_absences_put",
  "attendance_register_put",
  "attendance_settings_put",
  "audit_export_get",
  "auth_change_password_post",
  "auth_login_failed",
  "auth_login_paused",
  "auth_login_post",
  "auth_logout_post",
  "auth_reset_password_post",
  "auth_second_step_failed",
  "family_learners_absences_delete",
  "family_learners_absences_post",
  "fees_invoice_design_put",
  "fees_invoices_bulk_cancel_post",
  "fees_invoices_bulk_discount_post",
  "fees_invoices_bulk_post",
  "fees_invoices_cancel_post",
  "fees_invoices_discount_post",
  "fees_invoices_email_post",
  "fees_invoices_export_get",
  "fees_invoices_post",
  "fees_reminders_post",
  "fees_payments_email_post",
  "fees_payments_post",
  "fees_payments_reverse_post",
  "fees_receipts_release_post",
  "fees_receipts_reserve_post",
  "fees_structures_delete",
  "fees_structures_issue_post",
  "fees_structures_post",
  "fees_structures_put",
  "learners_access_bulk_post",
  "learners_access_delete",
  "learners_access_post",
  "learners_enrol_post",
  "learners_enrolments_end_post",
  "learners_enrolments_move_post",
  "learners_enrolments_post",
  "learners_cards_get",
  "learners_export_get",
  "learners_guardians_delete",
  "learners_guardians_post",
  "learners_guardians_put",
  "learners_houses_delete",
  "learners_houses_post",
  "learners_houses_put",
  "learners_import_post",
  "learners_photo_delete",
  "learners_photo_put",
  "learners_post",
  "learners_put",
  "learners_status_post",
  "learners_year_move_post",
  "organisation_positions_delete",
  "organisation_positions_move_post",
  "organisation_positions_post",
  "organisation_positions_put",
  "people_devices_delete",
  "people_devices_put",
  "organisation_positions_starter_post",
  "people_invitations_post",
  "people_invitations_put",
  "people_invitations_resend_post",
  "people_invitations_revoke_post",
  "people_members_put",
  "people_members_roles_put",
  "people_members_two_factor_delete",
  "people_roles_built_in_put",
  "people_roles_delete",
  "people_roles_post",
  "people_roles_put",
  "platform_schools_invite_post",
  "platform_schools_post",
  "platform_schools_modules_put",
  "platform_schools_status_put",
  "requests_decide_post",
  "requests_post",
  "requests_types_delete",
  "requests_types_post",
  "requests_types_put",
  "requests_withdraw_post",
  "schedule_activities_delete",
  "schedule_activities_post",
  "schedule_activities_put",
  "schedule_day_put",
  "schedule_holidays_post",
  "schedule_timetable_copy_post",
  "schedule_timetable_lesson_put",
  "schedule_timetable_publish_post",
]);
export type AuditAction = z.infer<typeof auditActionSchema>;

/** Changing routes the portal does not record itself, with the reason. */
export const auditSkipped: Readonly<Record<string, string>> = {
  _auth_session_delete: "Only empties the browser's copy of the session; signing out itself is recorded as auth_logout_post.",
  requests_stand_in_put: "Who decides for somebody while they are away; each decision is recorded with who made it.",
  account_dashboard_put: "How somebody arranged their own dashboard.",
  account_device_post: "A device says that it is in use; nothing in the school changes.",
  account_refused_post: "Reports a change that was not saved.",
  account_refused_settled_post: "The change itself is recorded when it is saved.",
  account_two_factor_start_post: "Nothing changes until the code is confirmed.",
  admissions_track_post: "Only reads.",
  auth_device_check_post: "Only reads.",
  auth_forgot_password_post: "Anyone can ask for a link; the reset itself is recorded.",
  auth_invitation_accept_post: "No session yet; the first sign-in is recorded.",
  auth_invitation_preview_post: "Only reads.",
  auth_login_post: "Recorded by identity-service, together with the session.",
  auth_resend_verification_post: "Anyone can ask for a link.",
  auth_reset_password_post: "Recorded by identity-service, which knows whose password it was.",
  auth_signup_post: "No session yet; the first sign-in is recorded.",
  auth_two_factor_post: "Recorded by identity-service as a sign-in.",
  auth_verify_email_post: "No session yet.",
  drafts_delete: "A draft is private and nothing in the school changes.",
  drafts_put: "A draft is private and nothing in the school changes.",
  fees_invoices_email_preview_post: "Only reads.",
  fees_payments_email_preview_post: "Only reads.",
  learners_import_check_post: "Only reads.",
  learners_import_compare_post: "Only reads.",
  platform_auth_forgot_password_post: "Anyone can ask for a link; the new password is in the console's own log.",
  platform_auth_login_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_auth_logout_post: "Belongs to no school, and changes nothing.",
  platform_auth_reset_password_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_auth_verify_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_requests_approve_post: "Recorded by identity-service in the new school's log and the console's own.",
  platform_requests_decline_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_team_delete: "Belongs to no school: identity-service keeps the console's own log.",
  platform_team_invite_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_team_post: "Belongs to no school: identity-service keeps the console's own log.",
  platform_team_put: "Belongs to no school: identity-service keeps the console's own log.",
  platform_schools_invite_post: "Recorded by identity-service in that school's own log.",
  platform_schools_modules_put: "Recorded by identity-service in that school's own log.",
  platform_schools_status_put: "Recorded by identity-service in that school's own log.",
  platform_schools_post: "Recorded by identity-service in the new school's own log.",
  school_requests_confirm_post: "No school exists yet.",
  school_requests_post: "No school exists yet.",
};

/** `POST`, `/api/fees/invoices/:id/cancel` → `fees_invoices_cancel_post`. */
export function auditActionKey(method: string, routePattern: string): string {
  return [
    ...routePattern
      .replace(/^\/api\//, "")
      .split("/")
      .filter(segment => segment && !segment.startsWith(":") && !segment.startsWith("[")),
    method.toLowerCase(),
  ].join("_").replaceAll("-", "_");
}

const areaByPrefix: Record<string, AuditArea> = {
  academics: "academics",
  account: "account",
  admin: "settings",
  admissions: "admissions",
  announcements: "schedule",
  applications: "admissions",
  assessment: "assessment",
  attendance: "attendance",
  audit: "settings",
  auth: "account",
  family: "attendance",
  fees: "finance",
  learners: "learners",
  organisation: "people",
  people: "people",
  platform: "settings",
  schedule: "schedule",
};

export function auditArea(action: AuditAction): AuditArea {
  return areaByPrefix[action.split("_")[0] ?? ""] ?? "settings";
}

export const auditEventSchema = z.object({
  id: uuidV7Schema,
  actor_user_id: uuidV7Schema.nullable(),
  actor_name: z.string().nullable(),
  area: auditAreaSchema,
  /** Usually an `AuditAction`; older events may carry a retired one. */
  action: z.string(),
  subject_id: uuidV7Schema.nullable(),
  subject_label: z.string().nullable(),
  ip: z.string().nullable(),
  created_at: z.iso.datetime(),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;

/** Written by the portal after a change succeeded. The actor comes from its session. */
export const recordAuditEventRequestSchema = tenantScopeSchema.extend({
  actor_user_id: uuidV7Schema.nullable(),
  actor_name: z.string().max(200).nullable(),
  action: auditActionSchema,
  subject_id: uuidV7Schema.nullable(),
  subject_label: z.string().max(200).nullable(),
});
export type RecordAuditEventInput = z.infer<typeof recordAuditEventRequestSchema>;

const filterFields = {
  area: auditAreaSchema.optional(),
  actor_user_id: uuidV7Schema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
};
export const auditListQuerySchema = paginationQuerySchema.extend(filterFields);
export const auditListWithSessionQuerySchema = auditListQuerySchema.extend({
  ...accountSessionSchema.shape,
  /** Decides where a day starts and ends. */
  time_zone: z.string().max(64).default("UTC"),
});
export type AuditListQuery = z.infer<typeof auditListWithSessionQuerySchema>;
export const auditListResponseSchema = paginatedSchema(auditEventSchema);
export type AuditListResponse = z.infer<typeof auditListResponseSchema>;

/** The most events one export holds; the page says so when it is reached. */
export const AUDIT_EXPORT_LIMIT = 5000;
export const auditExportQuerySchema = z.object(filterFields);
export const auditExportWithSessionQuerySchema = auditExportQuerySchema.extend({
  ...accountSessionSchema.shape,
  time_zone: z.string().max(64).default("UTC"),
});
export const auditExportResponseSchema = apiEnvelopeSchema(z.array(auditEventSchema));
export type AuditExportResponse = z.infer<typeof auditExportResponseSchema>;
