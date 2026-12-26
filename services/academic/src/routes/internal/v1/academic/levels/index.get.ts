import type { EducationLevel } from "@athena/contracts";
import { educationLevelListResponseSchema, institutionScopeQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listLevels } from "../../../../../queries/academic/levels";
import { getDatabase } from "../../../../../utils/db";
import { toEducationLevel } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "List education levels",
    description: "Every level of an institution, first to last.",
    operationId: "listEducationLevels",
    responses: {
      200: { description: "Education levels" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: EducationLevel[] }> => {
  const { tenant_id, institution_id } = await getValidatedQuery(event, institutionScopeQuerySchema.parse);
  const db = getDatabase(event);

  const levels = await withTenant(db, tenant_id, tx => listLevels(tx, tenant_id, institution_id));
  return educationLevelListResponseSchema.parse({
    data: levels.map(toEducationLevel),
  });
});
