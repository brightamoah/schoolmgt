import type { Teacher } from "@athena/contracts";
import { institutionScopeSchema, teacherListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadTeachers } from "../../../../../utils/teachers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Teaching staff of a school",
    description: "People added as teachers and those who already teach, with the subjects they can teach.",
    operationId: "listTeachers",
    responses: {
      200: { description: "Teachers" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Teacher[] }> => {
  const query = await getValidatedQuery(event, institutionScopeSchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadTeachers(tx, query.tenant_id, query.institution_id));
  return teacherListResponseSchema.parse({ data });
});
