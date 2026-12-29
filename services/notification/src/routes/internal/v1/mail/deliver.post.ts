import { deliverMailResponseSchema, mailJobSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { getBindings } from "../../../../utils/bindings";
import { getDatabase } from "../../../../utils/db";
import { deliverMail } from "../../../../utils/mailQueue";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Deliver queued emails that are due",
    operationId: "deliverMail",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const job = await readValidatedBody(event, mailJobSchema.parse);
  return deliverMailResponseSchema.parse({
    data: {
      retry_in: await deliverMail(getDatabase(event), getBindings(event).FILES, job),
    },
  });
});
