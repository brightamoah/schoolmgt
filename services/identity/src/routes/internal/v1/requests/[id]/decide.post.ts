import { decideRequestWithSessionSchema, idParamsSchema, savedRequestResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { requireRequestActor } from "../../../../../utils/requestActor";
import { decideRequest } from "../../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Approve or decline the open step",
    operationId: "decideRequest",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideRequestWithSessionSchema.parse);
  const result = await withTenant(getDatabase(event), input.tenant_id, async tx =>
    decideRequest(tx, input.tenant_id, id, input, await requireRequestActor(tx, input)));
  return savedRequestResponseSchema.parse(result);
});
