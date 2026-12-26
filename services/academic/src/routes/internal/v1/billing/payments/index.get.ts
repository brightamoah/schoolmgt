import { paymentListResponseSchema, paymentListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { pagePayments } from "../../../../../queries/billing/accounts";
import { toPayment } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Payments, filtered and paginated",
    operationId: "listPayments",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, paymentListWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const { rows, total } = await withTenant(db, query.tenant_id, tx => pagePayments(tx, query));
  return paymentListResponseSchema.parse({
    data: rows.map(toPayment),
    meta: { total, page: query.page, page_size: query.page_size },
  });
});
