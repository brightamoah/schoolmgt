import { idParamsSchema, savedLearnerResponseSchema, updateLearnerWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { admissionNumberExists, findLearner, updateLearner } from "../../../../../../queries/student/learners";
import { claimChange } from "../../../../../../utils/changes";
import { getDatabase } from "../../../../../../utils/db";
import { rethrowStudentUnique, studentErrors } from "../../../../../../utils/errors";
import { assertHouse, learnerEdits, loadLearner } from "../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Update a learner",
    description: "Changes a learner's personal, school and health details. Status has its own endpoint. With `version`, an edit that started from an older record is refused; health notes left out stay as they are.",
    operationId: "updateLearner",
    responses: {
      200: { description: "Learner updated" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "ADMISSION_NUMBER_TAKEN, LEARNER_CHANGED or CHANGE_ID_USED" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateLearnerWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const result = await withTenant(db, tenantId, async (tx) => {
      if (input.change && !await claimChange(tx, tenantId, "learner_details", input.change, {
        userId: input.actor_user_id,
        target: id,
      })) {
        return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
      }
      const current = await findLearner(tx, tenantId, id);
      if (!current) throw studentErrors.learnerNotFound();
      // Before the other rules: the newer record may already satisfy them.
      if (input.version !== undefined && input.version !== current.version) throw studentErrors.learnerChanged();
      await assertHouse(tx, tenantId, current.institutionId, input.house_id);

      if (
        current.admissionNumber !== input.admission_number
        && await admissionNumberExists(tx, tenantId, current.institutionId, input.admission_number)
      ) {
        throw studentErrors.admissionNumberTaken();
      }

      if (!await updateLearner(tx, tenantId, id, learnerEdits(input, input.admission_number), input.version)) {
        throw studentErrors.learnerChanged();
      }
      return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
    });
    return savedLearnerResponseSchema.parse(result);
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
