import { enrolLearnerWithTenantRequestSchema, idParamsSchema, savedLearnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findLearner } from "../../../../../../../queries/student/learners";
import { isRepeated } from "../../../../../../../utils/changes";
import { getDatabase } from "../../../../../../../utils/db";
import { placeLearners } from "../../../../../../../utils/enrolment";
import { rethrowStudentUnique, studentErrors } from "../../../../../../../utils/errors";
import { loadLearner } from "../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Enrol a learner in a class",
    description:
      "Places a current learner in a class of an open academic year. One active enrolment per learner per year; full classes are refused unless override_capacity is sent.",
    operationId: "enrolLearner",
    responses: {
      201: { description: "Enrolled; returns the learner" },
      404: { description: "LEARNER_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, CLASS_ARCHIVED, CLASS_FULL, ALREADY_ENROLLED or LEARNER_NOT_ACTIVE" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, enrolLearnerWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const result = await withTenant(db, tenantId, async (tx) => {
      if (await isRepeated(tx, tenantId, "learner_class", input, id)) {
        return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
      }
      const current = await findLearner(tx, tenantId, id);
      if (!current) throw studentErrors.learnerNotFound();

      await placeLearners(tx, tenantId, {
        institutionId: current.institutionId,
        classGroupId: input.class_group_id,
        learnerIds: [id],
        programmeId: input.programme_id,
        enrolledOn: input.enrolled_on,
        overrideCapacity: input.override_capacity,
      });
      return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
    });

    event.res.status = 201;
    return savedLearnerResponseSchema.parse(result);
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
