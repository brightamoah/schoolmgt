import { bulkInvoiceWithContextRequestSchema, issueFeesResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { issueBulkInvoices } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Issue the same invoice to many learners, or preview it",
    operationId: "issueBulkInvoices",
    responses: {
      200: { description: "Success" },
      422: { description: "DUE_DATE_PAST or AUDIENCE_TOO_LARGE" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, bulkInvoiceWithContextRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => issueBulkInvoices(tx, input));
  return issueFeesResponseSchema.parse({ data });
});
