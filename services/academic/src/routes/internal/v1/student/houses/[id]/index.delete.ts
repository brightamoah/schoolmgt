import type { OkResponse } from "@athena/contracts";
import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { countHouseLearners, deleteHouse } from "../../../../../../queries/student/houses";
import { getDatabase } from "../../../../../../utils/db";
import { studentErrors } from "../../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Delete a house",
    description: "Deletes a house no learner belongs to. Houses with learners are deactivated instead.",
    operationId: "deleteHouse",
    responses: {
      200: { description: "House deleted" },
      404: { description: "HOUSE_NOT_FOUND" },
      409: { description: "HOUSE_IN_USE" },
    },
  },
});

export default defineHandler(async (event): Promise<OkResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  const db = getDatabase(event);

  await withTenant(db, tenantId, async (tx) => {
    if ((await countHouseLearners(tx, tenantId, id)) > 0) throw studentErrors.houseInUse();
    if (!(await deleteHouse(tx, tenantId, id))) throw studentErrors.houseNotFound();
  });

  return okResponseSchema.parse({ ok: true });
});
