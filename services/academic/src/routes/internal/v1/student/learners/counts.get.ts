import type { LearnerCounts } from "@athena/contracts";
import { institutionScopeQuerySchema, learnerCountsResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findActiveYear } from "../../../../../queries/academic/years";
import { countEnrolledInYear } from "../../../../../queries/student/enrolments";
import { countCurrentLearners } from "../../../../../queries/student/learners";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Learner counts",
    description: "Current learners of an institution and how many are enrolled in the active academic year.",
    operationId: "getLearnerCounts",
    responses: {
      200: { description: "Counts" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: LearnerCounts }> => {
  const { tenant_id: tenantId, institution_id: institutionId } = await getValidatedQuery(
    event,
    institutionScopeQuerySchema.parse,
  );
  const db = getDatabase(event);

  const counts = await withTenant(db, tenantId, async (tx) => {
    const activeYear = await findActiveYear(tx, tenantId, institutionId);
    return {
      active: await countCurrentLearners(tx, tenantId, institutionId),
      enrolled: activeYear
        ? await countEnrolledInYear(tx, tenantId, institutionId, activeYear.id)
        : 0,
    };
  });

  return learnerCountsResponseSchema.parse({ data: counts });
});
