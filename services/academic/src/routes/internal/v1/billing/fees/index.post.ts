import { feeStructureResponseSchema, saveFeeStructureWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveFeeStructure } from "../../../../../utils/billing";
import { getDatabase } from "../../../../../utils/db";
import { billingErrors, rethrowUnique } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Create fees",
    operationId: "createFees",
    responses: {
      200: { description: "Success" },
      404: { description: "YEAR_NOT_FOUND, PERIOD_NOT_FOUND or LEVEL_NOT_FOUND" },
      409: { description: "FEES_NAME_TAKEN, FEES_INVOICED or YEAR_CLOSED" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveFeeStructureWithContextRequestSchema.parse);
  const db = getDatabase(event);
  try {
    const data = await withTenant(db, input.tenant_id, tx => saveFeeStructure(tx, null, input));
    return feeStructureResponseSchema.parse({ data });
  }
  catch (error) {
    return rethrowUnique(error, billingErrors.feesNameTaken);
  }
});
