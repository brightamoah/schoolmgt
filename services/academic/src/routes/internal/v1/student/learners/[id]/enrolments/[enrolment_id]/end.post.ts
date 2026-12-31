import { endEnrolmentWithTenantRequestSchema, enrolmentParamsSchema, savedLearnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { closeEnrolment, findEnrolment } from "../../../../../../../../queries/student/enrolments";
import { isRepeated } from "../../../../../../../../utils/changes";
import { getDatabase } from "../../../../../../../../utils/db";
import { today } from "../../../../../../../../utils/enrolmentRules";
import { studentErrors } from "../../../../../../../../utils/errors";
import { loadLearner } from "../../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "End an enrolment",
    description:
      "Closes an active enrolment as completed, promoted, repeated, transferred or withdrawn. The learner's own status is unchanged.",
    operationId: "endEnrolment",
    responses: {
      200: { description: "Ended; returns the learner" },
      404: { description: "ENROLMENT_NOT_FOUND" },
      409: { description: "ENROLMENT_CLOSED" },
      422: { description: "INVALID_DATE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id, enrolment_id: enrolmentId } = await getValidatedRouterParams(event, enrolmentParamsSchema.parse);
  const input = await readValidatedBody(event, endEnrolmentWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  const result = await withTenant(db, tenantId, async (tx) => {
    if (await isRepeated(tx, tenantId, "learner_class", input, id)) {
      return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
    }
    const enrolment = await findEnrolment(tx, tenantId, id, enrolmentId);
    if (!enrolment) throw studentErrors.enrolmentNotFound();

    const leftOn = input.left_on ?? today();
    if (leftOn < enrolment.enrolledOn) throw studentErrors.invalidDate();

    const closed = await closeEnrolment(tx, tenantId, enrolment.id, {
      status: input.status,
      leftOn,
      reason: input.reason,
    });
    if (!closed) throw studentErrors.enrolmentClosed();
    return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
  });

  return savedLearnerResponseSchema.parse(result);
});
