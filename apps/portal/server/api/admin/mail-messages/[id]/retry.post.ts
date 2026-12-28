import { idParamsSchema, retryMailResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return callService(
    event,
    "NOTIFICATION",
    `/internal/v1/mail/messages/${encodeId(id)}/retry`,
    {
      method: "POST",
      body: { tenant_id: session.tenant.id },
    },
    payload => retryMailResponseSchema.parse(payload),
  );
});
