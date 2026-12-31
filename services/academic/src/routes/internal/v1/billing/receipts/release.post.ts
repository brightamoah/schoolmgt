import { releaseReceiptsResponseSchema, releaseReceiptsWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { giveBackReceipts } from "../../../../../utils/receiptNumbers";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Give back the receipt numbers of a device",
    description: "They are kept as unused and never handed out again.",
    operationId: "releaseReceipts",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, releaseReceiptsWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx => giveBackReceipts(tx, input));
  return releaseReceiptsResponseSchema.parse({ data });
});
