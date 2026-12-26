import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deletePlannedYear, listYearUses, lockYear } from "../../../../../../queries/academic/years";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, recordInUse } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete an academic year",
    description: "Deletes a planned year that nothing uses, together with its periods.",
    operationId: "deleteAcademicYear",
    responses: {
      200: { description: "Academic year deleted" },
      404: { description: "YEAR_NOT_FOUND" },
      409: { description: "YEAR_STARTED or IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, tenantId, async (tx) => {
    const year = await lockYear(tx, tenantId, id);
    if (!year) throw academicErrors.yearNotFound();
    if (year.status !== "planned") throw academicErrors.yearStarted(year.name);

    const uses = await listYearUses(tx, tenantId, id);
    if (uses.length > 0) throw recordInUse(uses);
    if (!(await deletePlannedYear(tx, tenantId, id))) throw academicErrors.yearStarted(year.name);
  });

  return okResponseSchema.parse({ ok: true });
});
