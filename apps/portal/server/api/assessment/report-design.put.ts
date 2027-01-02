import { reportCardDesignResponseSchema, saveReportCardDesignRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Assessment"],
    summary: "Save report card design",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "assessment.manage");
  const input = await readValidatedBody(event, saveReportCardDesignRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return assessmentRequest(
    event,
    session.tenant.id,
    { method: "PUT", path: "report-design", body: input },
    payload => reportCardDesignResponseSchema.parse(payload),
  );
});
