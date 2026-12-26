import type { Programme } from "@athena/contracts";
import { institutionScopeQuerySchema, programmeListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listProgrammes } from "../../../../../queries/academic/programmes";
import { getDatabase } from "../../../../../utils/db";
import { toProgramme } from "../../../../../utils/mappers";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "List programmes",
    description: "Every programme (degree, diploma, track or stream) of an institution, by name.",
    operationId: "listProgrammes",
    responses: {
      200: { description: "Programmes" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: Programme[] }> => {
  const { tenant_id, institution_id } = await getValidatedQuery(event, institutionScopeQuerySchema.parse);
  const db = getDatabase(event);

  const rows = await withTenant(db, tenant_id, tx => listProgrammes(tx, tenant_id, institution_id));
  return programmeListResponseSchema.parse({
    data: rows.map(toProgramme),
  });
});
