import { mailMessageListResponseSchema, mailMessageListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listMailMessages } from "../../../../../queries/notification/mailMessages";
import { getDatabase } from "../../../../../utils/db";
import { toMailMessage } from "../../../../../utils/mailQueue";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "A school's emails, newest first",
    operationId: "listMailMessages",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, mailMessageListWithTenantQuerySchema.parse);
  const { rows, total } = await withTenant(getDatabase(event), query.tenant_id, tx =>
    listMailMessages(tx, query.tenant_id, { status: query.status, page: query.page, pageSize: query.page_size }));
  return mailMessageListResponseSchema.parse({
    data: rows.map(toMailMessage),
    meta: { page: query.page, page_size: query.page_size, total },
  });
});
