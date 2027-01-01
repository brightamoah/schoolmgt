import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "List schools accessible to the signed-in user",
  },
});

/** The schools this person may work with, for the school menu and settings. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const institutions = await listAllowedInstitutions(event, session.tenant.id);
  const { schoolPermissions } = event.context;
  return {
    data: institutions.map(item => (schoolPermissions
      ? { ...item, my_permissions: schoolPermissions[item.id] ?? [] }
      : item)),
  };
});
