import type { PublicIntake } from "@athena/contracts";
import { acceptsApplications, hasModule, intakeListResponseSchema, publicIntakeListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admissions"],
    summary: "List public open admission intakes",
  },
});

/** Public: the intakes families can apply to today. */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const institutions = await listTenantInstitutions(event, tenant.id);
  const { data } = await admissionsRequest(
    event,
    tenant.id,
    { method: "GET", path: "intakes/open" },
    payload => intakeListResponseSchema.parse(payload),
  );

  const open = data.flatMap((intake): PublicIntake[] => {
    const institution = institutions.find(item => item.id === intake.institution_id && item.status === "active" && hasModule(item, "admissions"));
    if (!institution || !acceptsApplications(intake, schoolToday(institution))) return [];
    return [
      {
        id: intake.id,
        institution_id: institution.id,
        institution_name: institution.name,
        country: institution.country_code,
        level_term: institution.level_term,
        name: intake.name,
        year_name: intake.year_name,
        closes_on: intake.closes_on,
        instructions: intake.instructions,
        levels: intake.levels.map(level => ({ level_id: level.level_id, level_name: level.level_name })),
      },
    ];
  });
  return publicIntakeListResponseSchema.parse({ data: open });
});
