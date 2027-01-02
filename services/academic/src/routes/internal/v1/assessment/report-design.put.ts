import type { ReportCardDesign } from "@athena/contracts";
import { reportCardDesignResponseSchema, saveReportCardDesignWithTenantRequestSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveReportCardDesign } from "../../../../utils/assessmentSetup";
import { getDatabase } from "../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["assessment"],
    summary: "Save report card design",
    description: "Template, header/table style, colours and section order for a school's terminal report cards.",
    operationId: "saveReportCardDesign",
    responses: {
      200: { description: "Saved report card design" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: ReportCardDesign }> => {
  const input = await readValidatedBody(event, saveReportCardDesignWithTenantRequestSchema.parse);
  const db = getDatabase(event);
  const design = await withTenant(db, input.tenant_id, tx =>
    saveReportCardDesign(tx, input.tenant_id, input.institution_id, input));
  return reportCardDesignResponseSchema.parse({ data: design });
});
