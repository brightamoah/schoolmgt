import { mailSendersSchema, mailSettingsResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const senders = await readValidatedBody(event, mailSendersSchema.parse);

  return callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/settings/senders",
    {
      method: "PUT",
      body: { tenant_id: session.tenant.id, ...senders },
    },
    payload => mailSettingsResponseSchema.parse(payload),
  );
});
