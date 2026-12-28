import { emailAnnouncementStepRequestSchema, emailAnnouncementStepResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { queueAnnouncementStep } from "../../../../../../../utils/announcementEmails";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Queue the emails of the next guardians",
    description: "One step of the announcement workflow. Safe to repeat: nobody is emailed twice.",
    operationId: "emailAnnouncementStep",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { after, ...job } = await readValidatedBody(event, emailAnnouncementStepRequestSchema.parse);
  return emailAnnouncementStepResponseSchema.parse({
    data: {
      next: await queueAnnouncementStep(event, id, job, after),
    },
  });
});
