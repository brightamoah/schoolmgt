import { logoLinkQuerySchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Get school logo image",
  },
});

/**
 * The school comes from the address being visited, never from the request, so one school's site can
 * only ever show its own logo. Refusals look the same as a missing logo.
 */
export default defineHandler(async (event) => {
  const tenant = await resolveTenant(event);
  const query = await getValidatedQuery(event, logoLinkQuerySchema.parse);

  if (!tenant.logo_ref || !(await canViewLogo(event, tenant, query))) {
    throw createError({
      status: 404,
      statusText: "LOGO_NOT_FOUND",
      message: "This logo is not available.",
    });
  }

  const response = await fetchService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(tenant.id)}/logo`,
    { method: "GET" },
  );

  return sendPrivateImage(event, response, LOGO_LINK_WINDOW_MS / 1000);
});
