import { idParamsSchema, requestTypeResponseSchema, requestTypeWithSessionInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { isUniqueViolation } from "../../../../../utils/people";
import { requireRequestActor } from "../../../../../utils/requestActor";
import { requestErrors, saveRequestType } from "../../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Change a kind of request and its steps",
    operationId: "updateRequestType",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, requestTypeWithSessionInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    await requireRequestActor(tx, input, { manage: true });
    return saveRequestType(tx, input.tenant_id, input, id);
  }).catch((error: unknown) => {
    if (isUniqueViolation(error)) throw requestErrors.typeNameTaken();
    throw error;
  });
  return requestTypeResponseSchema.parse({ data });
});
