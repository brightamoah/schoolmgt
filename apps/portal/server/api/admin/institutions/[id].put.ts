import { idParamsSchema, institutionInputSchema, institutionResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, institutionInputSchema.parse);

  const result = await callService(
    event,
    "TENANT",
    `/internal/v1/institutions/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id },
    },
    payload => institutionResponseSchema.parse(payload),
  );
  forgetInstitutions(session.tenant.id);

  return result;
});
