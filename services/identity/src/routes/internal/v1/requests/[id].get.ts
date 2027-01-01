import { accountSessionQuerySchema, idParamsSchema, staffRequestResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findRequest } from "../../../../queries/workflow/requests";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor } from "../../../../utils/requestActor";
import { maySee, requestErrors, toRequests } from "../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "One request with its steps",
    operationId: "getRequest",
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
    const actor = await requireRequestActor(tx, input);
    const row = await findRequest(tx, input.tenant_id, id);
    if (!row || !maySee(row, actor)) throw requestErrors.notFound();
    return (await toRequests(tx, input.tenant_id, [row], actor))[0];
  });
  return staffRequestResponseSchema.parse({ data });
});
