import { enrolmentParamsSchema, moveEnrolmentWithTenantRequestSchema, savedLearnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findClass } from "../../../../../../../../queries/academic/classes";
import { closeEnrolment, findEnrolment } from "../../../../../../../../queries/student/enrolments";
import { isRepeated } from "../../../../../../../../utils/changes";
import { getDatabase } from "../../../../../../../../utils/db";
import { placeLearners } from "../../../../../../../../utils/enrolment";
import { today } from "../../../../../../../../utils/enrolmentRules";
import { rethrowStudentUnique, studentErrors } from "../../../../../../../../utils/errors";
import { loadLearner } from "../../../../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Move a learner to another class",
    description:
      "Within the same academic year: closes the current enrolment as moved and opens one in the new class, keeping the history.",
    operationId: "moveEnrolment",
    responses: {
      200: { description: "Moved; returns the learner" },
      404: { description: "ENROLMENT_NOT_FOUND" },
      409: { description: "ENROLMENT_CLOSED, SAME_CLASS, YEAR_CLOSED, CLASS_ARCHIVED or CLASS_FULL" },
      422: { description: "DIFFERENT_YEAR, INVALID_DATE or INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id, enrolment_id: enrolmentId } = await getValidatedRouterParams(event, enrolmentParamsSchema.parse);
  const input = await readValidatedBody(event, moveEnrolmentWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const result = await withTenant(db, tenantId, async (tx) => {
      if (await isRepeated(tx, tenantId, "learner_class", input, id)) {
        return { data: await loadLearner(tx, tenantId, id, true), repeated: true };
      }
      const enrolment = await findEnrolment(tx, tenantId, id, enrolmentId);
      if (!enrolment) throw studentErrors.enrolmentNotFound();
      if (enrolment.status !== "active") throw studentErrors.enrolmentClosed();
      if (enrolment.classGroupId === input.class_group_id) throw studentErrors.sameClass();

      const target = await findClass(tx, tenantId, input.class_group_id);
      if (target && target.academicYearId !== enrolment.academicYearId) throw studentErrors.differentYear();

      const movedOn = input.moved_on ?? today();
      if (movedOn < enrolment.enrolledOn) throw studentErrors.invalidDate();

      const closed = await closeEnrolment(tx, tenantId, enrolment.id, {
        status: "moved",
        leftOn: movedOn,
        reason: input.reason,
      });
      if (!closed) throw studentErrors.enrolmentClosed();

      await placeLearners(tx, tenantId, {
        institutionId: enrolment.institutionId,
        classGroupId: input.class_group_id,
        learnerIds: [id],
        programmeId: enrolment.programmeId,
        enrolledOn: movedOn,
        overrideCapacity: input.override_capacity,
      });
      return { data: await loadLearner(tx, tenantId, id, true), repeated: false };
    });

    return savedLearnerResponseSchema.parse(result);
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
