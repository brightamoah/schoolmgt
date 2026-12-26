import type { Learner } from "@athena/contracts";
import { idParamsSchema, learnerResponseSchema, updateLearnerWithTenantRequestSchema } from "@athena/contracts";

import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { admissionNumberExists, findLearner, updateLearner } from "../../../../../../queries/student/learners";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowStudentUnique, studentErrors } from "../../../../../../utils/errors";
import { assertHouse, learnerValues, loadLearner } from "../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Update a learner",
    description: "Changes a learner's personal, school and health details. Status has its own endpoint.",
    operationId: "updateLearner",
    responses: {
      200: { description: "Learner updated" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "ADMISSION_NUMBER_TAKEN" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const learner = await withTenant(db, tenantId, async (tx) => {
      const current = await findLearner(tx, tenantId, id);
      if (!current) throw studentErrors.learnerNotFound();
      await assertHouse(tx, tenantId, current.institutionId, input.house_id);

      if (
        current.admissionNumber !== input.admission_number
        && await admissionNumberExists(tx, tenantId, current.institutionId, input.admission_number)
      ) {
        throw studentErrors.admissionNumberTaken();
      }

      await updateLearner(tx, tenantId, id, learnerValues(input, input.admission_number));
      return loadLearner(tx, tenantId, id, true);
    });
    return learnerResponseSchema.parse({ data: learner });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
