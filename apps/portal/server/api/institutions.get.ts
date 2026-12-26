import { defineHandler } from "nuxt/server";

/** Institutions of the signed-in tenant, for the school switcher and settings. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  return { data: await listTenantInstitutions(event, session.tenant.id) };
});
