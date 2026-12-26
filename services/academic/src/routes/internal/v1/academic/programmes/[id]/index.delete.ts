import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { countProgrammeClasses, deleteProgramme, findProgramme } from "../../../../../../queries/academic/programmes";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, conflict } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete a programme",
    description: "Deletes a programme that no class uses. Programmes in use can be archived instead.",
    operationId: "deleteProgramme",
    responses: {
      200: { description: "Programme deleted" },
      404: { description: "PROGRAMME_NOT_FOUND" },
      409: { description: "PROGRAMME_IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, tenantId, async (tx) => {
    if (!(await findProgramme(tx, tenantId, id))) throw academicErrors.programmeNotFound();
    if ((await countProgrammeClasses(tx, tenantId, id)) > 0) {
      throw conflict(
        "PROGRAMME_IN_USE",
        "Classes use this programme, so it cannot be deleted. Archive it instead.",
      );
    }
    if (!(await deleteProgramme(tx, tenantId, id))) throw academicErrors.programmeNotFound();
  });

  return okResponseSchema.parse({ ok: true });
});
