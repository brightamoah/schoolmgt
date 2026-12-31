import { mailSettingsInputSchema, mailSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Update email server settings",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);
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
