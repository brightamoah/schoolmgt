import { queueMailRequestSchema, queueMailResponseSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { queueMail } from "../../../../utils/mailQueue";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Queue emails for a school",
    operationId: "queueMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, queueMailRequestSchema.parse);
  return queueMailResponseSchema.parse({
    data: {
      queued: await queueMail(event, input),
    },
  });
});
