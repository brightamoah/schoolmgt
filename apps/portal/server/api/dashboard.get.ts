import type { Dashboard, DashboardSection } from "@athena/contracts";
import {
  accountProfileResponseSchema,
  accountSessionListResponseSchema,
  addDays,
  BIRTHDAY_DAYS,
  dashboardQuerySchema,
  hasModule,
  hasPermission,
  mailSettingsResponseSchema,
  peopleSnapshotResponseSchema,
  schoolDashboardResponseSchema,
  tenantSettingsResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Dashboard"],
    summary: "Get school dashboard overview",
  },
});

/**
 * The whole dashboard in one request. Fans out to the services in parallel (one call each) and
 * asks each only for what the member may see. A failing service blanks its own section and is
 * named in `failed` instead of failing the page.
 */
export default defineHandler(async (event): Promise<{ data: Dashboard }> => {
  const session = await requireAuthenticatedSession(event);
  const query = await getValidatedQuery(event, dashboardQuerySchema.parse);
  const tenantId = session.tenant.id;
  const can = (permission: Parameters<typeof hasPermission>[1]) => hasPermission(session.user.permissions, permission);
  const account = new URLSearchParams({ tenant_id: tenantId, session_id: session.sessionId });

  // The school: the one asked for (checked against the tenant) or the first one.
  const institutions = await listAllowedInstitutions(event, tenantId);
  const institution = query.institution_id
    ? await requireInstitution(event, tenantId, query.institution_id)
    : institutions[0] ?? null;
  if (institution) event.context.schoolHere = institution.id;

  const isAdmin = can("settings.manage") && !session.user.someSchools && await hasEverySchool(event, tenantId);
  const canAcademics = can("academics.view");
  const canLearners = can("learners.view");
  const canAttendance = hasModule(institution, "attendance")
    && (can("attendance.take") || can("attendance.view") || can("attendance.manage"));
  const canFinance = hasModule(institution, "fees") && can("finance.view");
  const seesAllRegisters = can("attendance.manage") || can("attendance.view");

  const failed: DashboardSection[] = [];
  async function section<T>(name: DashboardSection, enabled: boolean, load: () => Promise<T>): Promise<T | null> {
    if (!enabled) return null;
    try {
      return await load();
    }
    catch {
      failed.push(name);
      return null;
    }
  }

  function schoolQuery(institutionId: string, date: string, currency: string) {
    const params = new URLSearchParams({
      tenant_id: tenantId,
      institution_id: institutionId,
      today: date,
      include_academics: String(canAcademics),
      include_learners: String(canLearners),
      include_attendance: String(canAttendance),
      include_finance: String(canFinance),
      currency,
    });
    if (canAttendance) {
      params.set("actor_user_id", session.user.id);
      params.set("actor_scope", seesAllRegisters
        ? "all"
        : "assigned");
      params.set("actor_can_manage", String(can("attendance.manage")));
    }
    return params;
  }

  const today = institution
    ? schoolToday(institution)
    : null;

  const [profile, devices, settings, mail, school, people, birthdays] = await Promise.all([
    section("profile", true, () => callService(
      event,
      "IDENTITY",
      `/internal/v1/account/profile?${account}`,
      { method: "GET" },
      payload => accountProfileResponseSchema.parse(payload).data,
    )),
    section("devices", true, () => callService(
      event,
      "IDENTITY",
      `/internal/v1/account/sessions?${account}`,
      { method: "GET" },
      payload => accountSessionListResponseSchema.parse(payload).data,
    )),
    section("institution", isAdmin, () => callService(
      event,
      "TENANT",
      `/internal/v1/tenants/${encodeURIComponent(tenantId)}/settings`,
      { method: "GET" },
      payload => tenantSettingsResponseSchema.parse(payload).data,
    )),
    section("mail", isAdmin, () => callService(
      event,
      "NOTIFICATION",
      `/internal/v1/mail/settings?tenant_id=${encodeURIComponent(tenantId)}`,
      { method: "GET" },
      payload => mailSettingsResponseSchema.parse(payload).data,
    )),
    section(
      "school",
      Boolean(institution && today) && (canAcademics || canLearners || canAttendance || canFinance),
      () => callService(
        event,
        "ACADEMIC",
        `/internal/v1/dashboard?${schoolQuery(institution!.id, today!, institution!.currency)}`,
        { method: "GET" },
        payload => schoolDashboardResponseSchema.parse(payload).data,
      ),
    ),
    section("people", can("people.view"), () => callService(
      event,
      "IDENTITY",
      `/internal/v1/people/counts?${account}`,
      { method: "GET" },
      payload => peopleSnapshotResponseSchema.parse(payload).data,
    )),
    section("birthdays", Boolean(institution && today) && (canLearners || can("organisation.view")), () =>
      loadBirthdays(event, session, {
        institution_id: institution!.id,
        from: today!,
        to: addDays(today!, BIRTHDAY_DAYS - 1),
      })),
  ]);

  return {
    data: {
      institution_id: institution?.id ?? null,
      profile,
      devices,
      institution: settings,
      mail,
      school,
      people,
      birthdays,
      failed,
    },
  };
});
