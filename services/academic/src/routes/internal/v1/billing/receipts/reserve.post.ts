import { reserveReceiptsResponseSchema, reserveReceiptsWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getDatabase } from "../../../../../utils/db";
import { reserveReceipts } from "../../../../../utils/receiptNumbers";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Set receipt numbers aside for a device",
    description: "Fills the device up to a fixed amount and returns every number it may still use, so asking again gives the same ones.",
    operationId: "reserveReceipts",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, reserveReceiptsWithContextRequestSchema.parse);
  const db = getDatabase(event);
  return reserveReceiptsResponseSchema.parse(await withTenant(db, input.tenant_id, tx => reserveReceipts(tx, input)));
});
