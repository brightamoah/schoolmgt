import { idParamsSchema, retryMailRequestSchema, retryMailResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findMailMessage, requeueMailMessage } from "../../../../../../queries/notification/mailMessages";
import { getDatabase } from "../../../../../../utils/db";
import { isShortLived } from "../../../../../../utils/deliveryRules";
import { dispatchMail } from "../../../../../../utils/mailQueue";

defineRouteMeta({
  openAPI: {
    tags: ["mail"],
    summary: "Send a failed email again",
    operationId: "retryMailMessage",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await readValidatedBody(event, retryMailRequestSchema.parse);
  const message = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const found = await findMailMessage(tx, tenantId, id);
    if (!found) {
      throw new HTTPError({ status: 404, statusText: "MAIL_NOT_FOUND", message: "The email was not found." });
    }
    if (isShortLived(found.template)) {
      throw new HTTPError({
        status: 409,
        statusText: "MAIL_TOO_OLD",
        message: "The link in this email no longer works. Ask for a new one.",
      });
    }
    return requeueMailMessage(tx, tenantId, id, new Date());
  });
  if (!message) {
    throw new HTTPError({ status: 409, statusText: "MAIL_NOT_FAILED", message: "This email did not fail." });
  }
  await dispatchMail(event, [
    {
      tenantId,
      messages: [message],
    },
  ]);
  return retryMailResponseSchema.parse({
    data: { email: message.recipient },
  });
});
