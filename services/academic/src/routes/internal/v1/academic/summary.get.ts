import type { AcademicSummary } from "@athena/contracts";
import { academicSummaryResponseSchema, institutionScopeQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { countActiveClasses } from "../../../../queries/academic/classes";
import { countOpenCourses } from "../../../../queries/academic/courses";
import { countActiveLevels } from "../../../../queries/academic/levels";
import { countOpenProgrammes } from "../../../../queries/academic/programmes";
import { countYears, findActiveYear } from "../../../../queries/academic/years";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Academic setup summary",
    description:
      "The active year and its current period, plus counts of years, active levels, open programmes, open courses and active classes.",
    operationId: "getAcademicSummary",
    responses: {
      200: { description: "Academic summary" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: AcademicSummary }> => {
  const { tenant_id: tenantId, institution_id: institutionId } = await getValidatedQuery(
    event,
    institutionScopeQuerySchema.parse,
  );
  const db = getDatabase(event);

  const summary = await withTenant(db, tenantId, async (tx) => {
    const activeYear = await findActiveYear(tx, tenantId, institutionId);
    return {
      active_year: activeYear
        ? { id: activeYear.id, name: activeYear.name, current_period: activeYear.periods[0]?.name ?? null }
        : null,
      years: await countYears(tx, tenantId, institutionId),
      levels: await countActiveLevels(tx, tenantId, institutionId),
      programmes: await countOpenProgrammes(tx, tenantId, institutionId),
      courses: await countOpenCourses(tx, tenantId, institutionId),
      classes: await countActiveClasses(tx, tenantId, institutionId),
    };
  });

  return academicSummaryResponseSchema.parse({ data: summary });
});
