import { emailAnnouncementResponseSchema, emailAnnouncementWithTenantRequestSchema, idParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { startAnnouncementEmails } from "../../../../../../../utils/announcementEmails";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Email an announcement to every guardian it is for",
    description: "Answers at once; a workflow queues the emails in steps.",
    operationId: "emailAnnouncement",
    responses: {
      200: { description: "Started, or nobody to email" },
      404: { description: "ANNOUNCEMENT_NOT_FOUND" },
      409: { description: "ANNOUNCEMENT_EMAILED" },
      422: { description: "ANNOUNCEMENT_STAFF_ONLY" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, emailAnnouncementWithTenantRequestSchema.parse);
  return emailAnnouncementResponseSchema.parse({
    data: await startAnnouncementEmails(event, id, input),
  });
});
