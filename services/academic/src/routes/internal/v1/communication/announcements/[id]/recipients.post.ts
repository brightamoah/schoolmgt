import { announcementRecipientsRequestSchema, announcementRecipientsResponseSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { nextRecipients } from "../../../../../../utils/announcements";
import { getDatabase } from "../../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "The next guardians to email an announcement to",
    operationId: "nextAnnouncementRecipients",
    responses: {
      200: { description: "Success" },
      404: { description: "ANNOUNCEMENT_NOT_FOUND" },
      409: { description: "ANNOUNCEMENT_EMAILED" },
      422: { description: "ANNOUNCEMENT_STAFF_ONLY" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, announcementRecipientsRequestSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    nextRecipients(tx, input.tenant_id, id, { institutionId: input.institution_id, after: input.after }));
  return announcementRecipientsResponseSchema.parse({ data });
});
