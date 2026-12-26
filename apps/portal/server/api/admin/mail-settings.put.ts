import { mailSettingsInputSchema, mailSettingsResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  const input = await readValidatedBody(event, mailSettingsInputSchema.parse);

  return callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/settings",
    {
      method: "PUT",
      body: { ...input, tenant_id: session.tenant.id },
    },
    payload => mailSettingsResponseSchema.parse(payload),
  );
});
