import { releaseReceiptsRequestSchema, releaseReceiptsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Give back the receipt numbers of a device",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, releaseReceiptsRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.collect", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "receipts/release",
      body: {
        ...input,
        ...context,
      },
    },
    payload => releaseReceiptsResponseSchema.parse(payload),
  );
});
