import { savedRequestResponseSchema, sendRequestWithSessionSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor, today } from "../../../../utils/requestActor";
import { sendRequest } from "../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Send a request",
    operationId: "sendRequest",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, sendRequestWithSessionSchema.parse);
  const result = await withTenant(getDatabase(event), input.tenant_id, async tx =>
    sendRequest(tx, input.tenant_id, input, await requireRequestActor(tx, input), today()));
  return savedRequestResponseSchema.parse(result);
});
