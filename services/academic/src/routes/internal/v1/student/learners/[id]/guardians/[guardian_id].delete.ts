import type { Learner } from "@athena/contracts";
import { learnerGuardianParamsSchema, learnerResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteGuardianIfUnused, deleteLink } from "../../../../../../../queries/student/guardians";
import { getDatabase } from "../../../../../../../utils/db";
import { studentErrors } from "../../../../../../../utils/errors";
import { loadLearner } from "../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Remove a guardian from a learner",
    description:
      "Unlinks the guardian. A guardian left with no learners and no portal account is deleted; one shared with siblings stays.",
    operationId: "removeLearnerGuardian",
    responses: {
      200: { description: "Removed; returns the learner" },
      404: { description: "GUARDIAN_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  const learner = await withTenant(db, tenantId, async (tx) => {
    if (!(await deleteLink(tx, tenantId, id, guardianId))) throw studentErrors.guardianNotFound();
    await deleteGuardianIfUnused(tx, tenantId, guardianId);
    return loadLearner(tx, tenantId, id, true);
  });

  return learnerResponseSchema.parse({ data: learner });
});
