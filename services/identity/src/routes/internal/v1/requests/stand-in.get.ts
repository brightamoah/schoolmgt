import { accountSessionQuerySchema, standInPageResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor } from "../../../../utils/requestActor";
import { loadStandIn } from "../../../../utils/standIns";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Who decides for me while I am away",
    operationId: "getStandIn",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await getValidatedQuery(event, accountSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const actor = await requireRequestActor(tx, input);
    return loadStandIn(tx, input.tenant_id, actor.id);
  });
  return standInPageResponseSchema.parse({ data });
});
