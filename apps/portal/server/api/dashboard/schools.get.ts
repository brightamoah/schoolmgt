import type { AllSchoolsResponse, Institution, SchoolFigures } from "@athena/contracts";
import { hasModule, schoolDashboardResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Dashboard"],
    summary: "Get multi-school dashboard summary",
  },
});

/**
 * All schools together, for tenant administrators. Every school is asked with its own date and currency, at the same
 * time; one that cannot answer has no figures and does not hide the others.
 */
export default defineHandler(async (event): Promise<AllSchoolsResponse> => {
  const session = await requireAuthenticatedSession(event);
  if (session.user.role !== "tenant_admin") {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "Only a tenant administrator can see all schools together.",
    });
  }

  async function figuresOf(school: Institution): Promise<SchoolFigures> {
    const about = {
      institution_id: school.id,
      name: school.name,
      code: school.code,
      currency: school.currency,
    };
    const query = new URLSearchParams({
      tenant_id: session.tenant.id,
      institution_id: school.id,
      today: schoolToday(school),
      include_academics: "true",
      include_learners: "true",
      include_attendance: String(hasModule(school, "attendance")),
      include_finance: String(hasModule(school, "fees")),
      currency: school.currency,
      actor_user_id: session.user.id,
      actor_scope: "all",
      actor_can_manage: "true",
    });
    try {
      const { data } = await callService(
        event,
        "ACADEMIC",
        `/internal/v1/dashboard?${query}`,
        { method: "GET" },
        payload => schoolDashboardResponseSchema.parse(payload),
      );
      const registers = data.attendance?.day.classes.flatMap(item => item.registers) ?? [];
      const submitted = registers.filter(register => register.status === "submitted");
      return {
        ...about,
        figures: {
          learners: data.learners?.active ?? 0,
          enrolled: data.learners?.enrolled ?? 0,
          classes: data.academics?.classes ?? 0,
          expected: submitted.reduce((sum, register) => sum + register.expected, 0),
          attended: submitted.reduce((sum, register) => sum + register.attended, 0),
          registers: registers.length,
          submitted: submitted.length,
          billed_minor: data.finance?.billed_minor ?? 0,
          collected_minor: data.finance?.collected_minor ?? 0,
          owed_minor: data.finance?.owed_minor ?? 0,
        },
      };
    }
    catch (error) {
      console.error("[portal] a school is missing from the summary", error);
      return { ...about, figures: null };
    }
  }

  const schools = (await listAllowedInstitutions(event, session.tenant.id)).filter(school => school.status === "active");
  return { data: await Promise.all(schools.map(figuresOf)) };
});
