import type { NamedUnusedReceipts } from "@athena/contracts";
import { reservedReceiptsQuerySchema, unusedReceiptsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Fees"],
    summary: "List receipt numbers set aside but not used",
  },
});

export default defineHandler(async (event): Promise<{ data: NamedUnusedReceipts }> => {
  const query = await getValidatedQuery(event, reservedReceiptsQuerySchema.parse);
  const { tenantId } = await requireBilling(event, "finance.view", query.institution_id);

  const { data } = await billingRequest(
    event,
    tenantId,
    { method: "GET", path: "receipts/unused", query },
    payload => unusedReceiptsResponseSchema.parse(payload),
  );
  const names = new Map((await memberNames(event, tenantId, [
    ...new Set(data.map(item => item.user_id)),
  ])).map(item => [item.id, item.name]));
  return {
    data: data.map(item => ({ ...item, user_name: names.get(item.user_id) ?? null })),
  };
});
