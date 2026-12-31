import type { TenantContextResponse } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Get resolved tenant context",
  },
});

export default defineHandler(async (event): Promise<TenantContextResponse> => {
  if (event.context.systemAddress) return { data: null };

  // `logo_ref` stays on the server; browsers only get a signed link.
  const { logo_ref: _, ...tenant } = await resolveTenant(event);

  return {
    data: {
      ...tenant,
      logo_url: await createLogoLink(event.context.tenant!),
      branding: {
        name: tenant.name,
        primary_color: tenant.primary_color,
        neutral_color: tenant.neutral_color,
      },
    },
  };
});
