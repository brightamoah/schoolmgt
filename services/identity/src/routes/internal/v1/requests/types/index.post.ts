import { requestTypeResponseSchema, requestTypeWithSessionInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { isUniqueViolation } from "../../../../../utils/people";
import { requireRequestActor } from "../../../../../utils/requestActor";
import { requestErrors, saveRequestType } from "../../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Add a kind of request",
    operationId: "createRequestType",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, requestTypeWithSessionInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    await requireRequestActor(tx, input, { manage: true });
    return saveRequestType(tx, input.tenant_id, input);
  }).catch((error: unknown) => {
    if (isUniqueViolation(error)) throw requestErrors.typeNameTaken();
    throw error;
  });
  return requestTypeResponseSchema.parse({ data });
});
