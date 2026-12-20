import { mailSettingsInputSchema, mailSettingsResponseSchema } from "@athena/contracts";

export default defineEventHandler(async (event) => {
  const session = await requireTenantAdmin(event);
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
