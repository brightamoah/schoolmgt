import type { Course } from "@athena/contracts";
import { courseListResponseSchema, institutionScopeQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listCourses } from "../../../../../queries/academic/courses";
import { getDatabase } from "../../../../../utils/db";
import { toCourse } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "List courses and subjects",
    description: "Every subject (school) or course/module (college) of an institution, by name.",
    operationId: "listCourses",
    responses: {
      200: { description: "Courses" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Course[] }> => {
  const { tenant_id, institution_id } = await getValidatedQuery(event, institutionScopeQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, tenant_id, tx => listCourses(tx, tenant_id, institution_id));
  return courseListResponseSchema.parse({
    data: rows.map(toCourse),
  });
});
