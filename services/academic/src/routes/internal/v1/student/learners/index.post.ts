import type { Learner } from "@athena/contracts";
import { createLearnerWithTenantRequestSchema, learnerResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { insertLearner } from "../../../../../queries/student/learners";
import { getDatabase } from "../../../../../utils/db";
import { placeLearners } from "../../../../../utils/enrolment";
import { rethrowStudentUnique } from "../../../../../utils/errors";
import { assertHouse, learnerValues, linkGuardian, loadLearner, resolveAdmissionNumber } from "../../../../../utils/learners";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Admit a learner",
    description:
      "Creates a learner, optionally with guardians (new or existing) and a first enrolment, in one transaction. A blank admission number is generated as <school code>/<year>/<sequence>.",
    operationId: "createLearner",
    responses: {
      201: { description: "Learner created" },
      404: { description: "GUARDIAN_NOT_FOUND" },
      409: {
        description:
          "ADMISSION_NUMBER_TAKEN, ADMISSION_NUMBER_UNAVAILABLE, GUARDIAN_ALREADY_LINKED, YEAR_CLOSED, CLASS_ARCHIVED or CLASS_FULL",
      },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Learner }> => {
  const input = await readValidatedBody(event, createLearnerWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;
  const institutionId = input.institution_id;

  try {
    const learner = await withTenant(db, tenantId, async (tx) => {
      await assertHouse(tx, tenantId, institutionId, input.house_id);
      const admissionNumber = await resolveAdmissionNumber(
        tx,
        tenantId,
        { id: institutionId, code: input.institution_code },
        input.admission_number,
        input.admission_date,
      );

      const { id } = await insertLearner(tx, {
        tenantId,
        institutionId,
        ...learnerValues(input, admissionNumber),
      });

      for (const link of input.guardians) await linkGuardian(tx, tenantId, id, link);

      if (input.enrolment) {
        await placeLearners(tx, tenantId, {
          institutionId,
          classGroupId: input.enrolment.class_group_id,
          learnerIds: [id],
          programmeId: input.enrolment.programme_id,
          enrolledOn: input.admission_date,
          overrideCapacity: input.enrolment.override_capacity,
        });
      }

      return loadLearner(tx, tenantId, id, true);
    });

    event.res.status = 201;
    return learnerResponseSchema.parse({ data: learner });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
