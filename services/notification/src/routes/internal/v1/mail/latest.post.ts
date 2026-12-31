import { latestMailRequestSchema, latestMailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { listLatestMail } from "../../../../queries/notification/mailMessages";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "How the newest email of one kind to each of these addresses is doing",
    operationId: "listLatestMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const { tenant_id: tenantId, template, recipients } = await readValidatedBody(event, latestMailRequestSchema.parse);
  const rows = await withTenant(getDatabase(event), tenantId, tx => listLatestMail(tx, tenantId, template, recipients));
  return latestMailResponseSchema.parse({
    data: rows.map(row => ({
      recipient: row.recipient,
      status: row.status,
      last_error: row.lastError,
      created_at: row.createdAt.toISOString(),
    })),
  });
});
