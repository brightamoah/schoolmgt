import type { TenantSettings } from "@athena/contracts";
import { tenantSettingsInputSchema, tenantSettingsParamsSchema } from "@athena/contracts";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { updateTenantSettings } from "../../../../../queries/tenant/tenants";
import { getDatabase } from "../../../../../utils/db";
import { loadTenantSettings, tenantNotFound } from "../../../../../utils/tenantSettings";

defineRouteMeta({
  openAPI: {
    tags: ["tenants"],
    summary: "Update institution settings",
    description: "Name, default language, time zone and self-service sign-up. Portal admins only.",
    operationId: "updateTenantSettings",
    responses: {
      200: { description: "Settings updated" },
      404: { description: "Tenant not found" },
    },
  },
});

export default defineHandler(async (event): Promise<{ data: TenantSettings }> => {
  const { id } = await getValidatedRouterParams(event, tenantSettingsParamsSchema.parse);
  const input = await readValidatedBody(event, tenantSettingsInputSchema.parse);
  const db = getDatabase(event);

  const updated = await updateTenantSettings(db, id, {
    name: input.name,
    defaultLocale: input.default_locale,
    timezone: input.timezone,
    selfSignupEnabled: input.self_signup_enabled,
    twoFactorPolicy: input.two_factor_policy,
    primaryColor: input.primary_color,
    neutralColor: input.neutral_color,
  });

  if (!updated) throw tenantNotFound();
  return { data: await loadTenantSettings(db, id) };
});
