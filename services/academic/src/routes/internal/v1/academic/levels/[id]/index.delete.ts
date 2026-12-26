import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { countLevelClasses, deleteLevel, findLevel } from "../../../../../../queries/academic/levels";
import { getDatabase } from "../../../../../../utils/db";
import { academicErrors, conflict } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["academic"],
    summary: "Delete an education level",
    description: "Deletes a level that no class uses. Levels in use can be deactivated instead.",
    operationId: "deleteEducationLevel",
    responses: {
      200: { description: "Education level deleted" },
      404: { description: "LEVEL_NOT_FOUND" },
      409: { description: "LEVEL_IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, tenantId, async (tx) => {
    if (!(await findLevel(tx, tenantId, id))) throw academicErrors.levelNotFound();
    if ((await countLevelClasses(tx, tenantId, id)) > 0) {
      throw conflict(
        "LEVEL_IN_USE",
        "Classes use this level, so it cannot be deleted. Deactivate it instead to hide it from new classes.",
      );
    }
    if (!(await deleteLevel(tx, tenantId, id))) throw academicErrors.levelNotFound();
  });

  return okResponseSchema.parse({ ok: true });
});
