import { idParamsSchema, issueFeesRequestSchema, issueFeesResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Issue invoices from a fee structure",
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, issueFeesRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.manage", input.institution_id);

  const result = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: `fees/${encodeId(id)}/issue`,
      body: {
        ...input,
        ...context,
      },
    },
    payload => issueFeesResponseSchema.parse(payload),
  );
  if (input.dry_run) {
    event.context.auditSkip = true;
    setToast(event, null);
  }
  else {
    setToast(event, "", {
      params: { count: result.data.issued },
    });
  }
  return result;
});
