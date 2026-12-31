import { idParamsSchema, learnerAccountQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Delete a fee structure",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const query = await getValidatedQuery(event, learnerAccountQuerySchema.parse);
  const { tenantId } = await requireBilling(event, "finance.manage", query.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "DELETE",
      path: `fees/${encodeId(id)}`,
      query,
    },
    () => ({ ok: true as const }),
  );
});
