import { mailSendersSchema, mailSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Update email sender addresses",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);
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
