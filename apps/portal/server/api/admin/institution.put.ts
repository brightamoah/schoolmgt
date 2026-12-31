import { tenantSettingsInputSchema, tenantSettingsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Update tenant and institution settings",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);
  const input = await readValidatedBody(event, tenantSettingsInputSchema.parse);

  const result = await callService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(session.tenant.id)}/settings`,
    { method: "PUT", body: input },
    payload => tenantSettingsResponseSchema.parse(payload),
  );

  forgetTenant(session.tenant.id);
  // The rule about two-step sign-in applies from the next request.
  forgetAllSessionChecks();
  return result;
});
