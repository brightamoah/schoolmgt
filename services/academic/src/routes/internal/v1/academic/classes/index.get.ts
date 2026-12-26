import type { ClassGroup } from "@athena/contracts";
import { classGroupListQuerySchema, classGroupListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listClasses } from "../../../../../queries/academic/classes";
import { getDatabase } from "../../../../../utils/db";
import { toClassGroup } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "List classes",
    description:
      "Classes of an institution, optionally for one academic year, ordered by level then name, with their teachers.",
    operationId: "listClassGroups",
    responses: {
      200: { description: "Classes" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ClassGroup[] }> => {
  const query = await getValidatedQuery(event, classGroupListQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, query.tenant_id, tx =>
    listClasses(tx, query.tenant_id, query.institution_id, query.academic_year_id));
  return classGroupListResponseSchema.parse({
    data: rows.map(toClassGroup),
  });
});
