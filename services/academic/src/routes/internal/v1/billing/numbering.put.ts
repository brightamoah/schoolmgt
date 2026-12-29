import { numberingResponseSchema, saveNumberingWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveNumbering } from "../../../../utils/billingNumbers";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Save how a school numbers its admissions, applications, staff IDs, invoices and receipts",
    operationId: "saveNumbering",
    responses: {
      200: { description: "Formats and next numbers" },
      409: { description: "The next number was already used" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveNumberingWithTenantRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx => saveNumbering(tx, input));
  return numberingResponseSchema.parse({ data });
});
