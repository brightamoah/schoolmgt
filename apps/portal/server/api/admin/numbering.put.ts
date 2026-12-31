import { numberingResponseSchema, saveNumberingRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Update document numbering formats",
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveNumberingRequestSchema.parse);
  const { tenantId, context } = await requireBilling(event, "settings.manage", input.institution_id);

  return billingRequest(
    event,
    tenantId,
    {
      method: "PUT",
      path: "numbering",
      body: { ...input, institution_code: context.institution_code, today: context.today },
    },
    payload => numberingResponseSchema.parse(payload),
  );
});
