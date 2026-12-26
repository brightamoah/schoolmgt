import { idParamsSchema, issueFeesResponseSchema, issueFeesWithContextRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { issueFees } from "../../../../../../utils/billing";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["billing"],
    summary: "Invoice every matching learner once, or count them with dry_run",
    operationId: "issueFees",
    responses: {
      200: { description: "Success" },
      404: { description: "FEES_NOT_FOUND" },
      409: { description: "YEAR_CLOSED" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, issueFeesWithContextRequestSchema.parse);
  const db = getDatabase(event);
  const data = await withTenant(db, input.tenant_id, tx => issueFees(tx, id, input));
  return issueFeesResponseSchema.parse({ data });
});
