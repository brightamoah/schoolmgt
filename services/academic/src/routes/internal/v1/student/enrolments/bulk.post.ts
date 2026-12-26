import type { ClassRoster } from "@athena/contracts";
import { bulkEnrolWithTenantRequestSchema, classRosterResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { findClass } from "../../../../../queries/academic/classes";
import { findYearHeader } from "../../../../../queries/academic/years";
import { listClassRoster } from "../../../../../queries/student/enrolments";
import { getDatabase } from "../../../../../utils/db";
import { placeLearners } from "../../../../../utils/enrolment";
import { academicErrors, rethrowStudentUnique } from "../../../../../utils/errors";
import { toClassRoster } from "../../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Enrol learners into a class",
    description:
      "Enrols up to 200 learners into one class in a single transaction (all or nothing). Returns the updated roster.",
    operationId: "bulkEnrol",
    responses: {
      201: { description: "Enrolled; returns the roster" },
      404: { description: "LEARNER_NOT_FOUND or CLASS_NOT_FOUND" },
      409: { description: "YEAR_CLOSED, CLASS_ARCHIVED, CLASS_FULL, ALREADY_ENROLLED or LEARNER_NOT_ACTIVE" },
      422: { description: "INVALID_REFERENCE" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassRoster }> => {
  const input = await readValidatedBody(event, bulkEnrolWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const tenantId = input.tenant_id;

  try {
    const roster = await withTenant(db, tenantId, async (tx) => {
      await placeLearners(tx, tenantId, {
        institutionId: input.institution_id,
        classGroupId: input.class_group_id,
        learnerIds: input.learner_ids,
        enrolledOn: input.enrolled_on,
        overrideCapacity: input.override_capacity,
      });
      const classGroup = await findClass(tx, tenantId, input.class_group_id);
      if (!classGroup) throw academicErrors.classNotFound();
      const year = await findYearHeader(tx, tenantId, classGroup.academicYearId);
      return toClassRoster(classGroup, year?.status === "closed", await listClassRoster(tx, tenantId, classGroup.id));
    });

    event.res.status = 201;
    return classRosterResponseSchema.parse({ data: roster });
  }
  catch (error) {
    rethrowStudentUnique(error);
  }
});
