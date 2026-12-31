import { addLearnerGuardianWithTenantRequestSchema, idParamsSchema, savedLearnerResponseSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { clearPrimary } from "../../../../../../../queries/student/guardians";
import { findLearner } from "../../../../../../../queries/student/learners";
import { isRepeated } from "../../../../../../../utils/changes";
import { getDatabase } from "../../../../../../../utils/db";
import { rethrowStudentUnique, studentErrors } from "../../../../../../../utils/errors";
import { linkGuardian, loadLearner } from "../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Add a guardian to a learner",
    description:
      "Links an existing guardian (found by phone, shared with siblings) or creates a new one. Marking the guardian primary removes the flag from the learner's other guardians.",
    operationId: "addLearnerGuardian",
    responses: {
      201: { description: "Guardian linked; returns the learner" },
      404: { description: "LEARNER_NOT_FOUND or GUARDIAN_NOT_FOUND" },
      409: { description: "GUARDIAN_ALREADY_LINKED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, addLearnerGuardianWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const result = await withTenant(db, tenantId, async (tx) => {
      if (await isRepeated(tx, tenantId, "guardian", input, id)) {
        return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
      }
      if (!(await findLearner(tx, tenantId, id))) throw studentErrors.learnerNotFound();
      if (input.is_primary) await clearPrimary(tx, tenantId, id);
      await linkGuardian(tx, tenantId, id, input);
      return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
    });

    event.res.status = 201;
    return savedLearnerResponseSchema.parse(result);
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
