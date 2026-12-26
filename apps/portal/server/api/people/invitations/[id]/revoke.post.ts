import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/people/invitations/${encodeURIComponent(id)}/revoke`,
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, session_id: session.sessionId },
    },
    payload => okResponseSchema.parse(payload),
  );
});
