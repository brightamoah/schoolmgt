import type { ClassRoster } from "@athena/contracts";
import { classRosterQuerySchema, classRosterResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { findClass } from "../../../../queries/academic/classes";
import { findYearHeader } from "../../../../queries/academic/years";
import { listClassRoster } from "../../../../queries/student/enrolments";
import { getDatabase } from "../../../../utils/db";
import { academicErrors } from "../../../../utils/errors";
import { toClassRoster } from "../../../../utils/studentMappers";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Class roster",
    description: "Learners actively enrolled in a class, by surname, with the class capacity.",
    operationId: "getClassRoster",
    responses: {
      200: { description: "Roster" },
      404: { description: "CLASS_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassRoster }> => {
  const query = await getValidatedQuery(event, classRosterQuerySchema.parse);
  const db = getDatabase(event);
  const tenantId = query.tenant_id;

  const roster = await withTenant(db, tenantId, async (tx) => {
    const classGroup = await findClass(tx, tenantId, query.class_group_id);
    if (!classGroup || classGroup.institutionId !== query.institution_id) throw academicErrors.classNotFound();
    const year = await findYearHeader(tx, tenantId, classGroup.academicYearId);
    const rows = await listClassRoster(tx, tenantId, classGroup.id);
    return toClassRoster(classGroup, year?.status === "closed", rows);
  });

  return classRosterResponseSchema.parse({ data: roster });
});
