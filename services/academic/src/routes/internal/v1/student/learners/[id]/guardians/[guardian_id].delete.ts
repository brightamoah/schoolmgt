import { changeWithActorQuerySchema, learnerGuardianParamsSchema, savedLearnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteGuardianIfUnused, deleteLink } from "../../../../../../../queries/student/guardians";
import { isRepeated } from "../../../../../../../utils/changes";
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

export default defineHandler(async (event) => {
  const { id, guardian_id: guardianId } = await getValidatedRouterParams(event, learnerGuardianParamsSchema.parse);
  const input = await getValidatedQuery(event, changeWithActorQuerySchema.parse);
  const tenantId = input.tenant_id;
  const db = getDatabase(event);

  const result = await withTenant(db, tenantId, async (tx) => {
    if (await isRepeated(tx, tenantId, "guardian", input, guardianId)) {
      return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
    }
    if (!(await deleteLink(tx, tenantId, id, guardianId))) throw studentErrors.guardianNotFound();
    await deleteGuardianIfUnused(tx, tenantId, guardianId);
    return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
  });

  return savedLearnerResponseSchema.parse(result);
});
