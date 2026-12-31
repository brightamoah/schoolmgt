import { reservedReceiptsWithTenantQuerySchema, unusedReceiptsResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { loadUnusedReceipts } from "../../../../../utils/receiptNumbers";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Receipt numbers set aside but not used",
    description: "Explains gaps in the receipts: who holds or held each number, on which device and since when.",
    operationId: "listUnusedReceipts",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, reservedReceiptsWithTenantQuerySchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, query.tenant_id, tx => loadUnusedReceipts(tx, query.tenant_id, query.institution_id));
  return unusedReceiptsResponseSchema.parse({ data });
});
