import { accountSessionQuerySchema, idParamsSchema, requestTypeResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { countRequestsOfType, deleteRequestType, findRequestType, updateRequestType } from "../../../../../queries/workflow/requests";
import { getDatabase } from "../../../../../utils/db";
import { requireRequestActor } from "../../../../../utils/requestActor";
import { requestErrors, toRequestType } from "../../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Delete a kind of request, or switch it off when it was used",
    operationId: "deleteRequestType",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    await requireRequestActor(tx, input, { manage: true });
    const type = await findRequestType(tx, input.tenant_id, id);
    if (!type) throw requestErrors.typeNotFound();
    const used = await countRequestsOfType(tx, input.tenant_id, id) > 0;
    if (used) await updateRequestType(tx, input.tenant_id, id, { active: false });
    else await deleteRequestType(tx, input.tenant_id, id);
    // Still active in the answer means that it is gone.
    return {
      ...toRequestType(type),
      active: !used,
    };
  });
  return requestTypeResponseSchema.parse({ data });
});
