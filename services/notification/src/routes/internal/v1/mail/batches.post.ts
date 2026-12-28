import { mailBatchesRequestSchema, mailBatchesResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { countMailBatches } from "../../../../queries/notification/mailMessages";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "How far the emails of these batches are",
    operationId: "countMailBatches",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const { tenant_id: tenantId, batch_ids: batchIds } = await readValidatedBody(event, mailBatchesRequestSchema.parse);
  return mailBatchesResponseSchema.parse({
    data: await withTenant(getDatabase(event), tenantId, tx => countMailBatches(tx, tenantId, batchIds)),
  });
});
