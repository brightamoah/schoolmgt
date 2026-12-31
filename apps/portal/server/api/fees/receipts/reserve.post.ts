import { reserveReceiptsRequestSchema, reserveReceiptsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "Set receipt numbers aside for a device",
  },
});

/** Devices ask again whenever they are connected; only new numbers are worth a line in the audit log. */
export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, reserveReceiptsRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "finance.collect", input.institution_id);

  const { data, added } = await billingRequest(
    event,
    tenantId,
    {
      method: "POST",
      path: "receipts/reserve",
      body: {
        ...input,
        ...context,
      },
    },
    payload => reserveReceiptsResponseSchema.parse(payload),
  );
  if (added === 0) markRepeated(event);
  setToast(event, "", {
    params: { count: data.numbers.length },
  });
  return { data };
});
