import { logoRefResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Admin"],
    summary: "Remove school logo",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");
  await requireEverySchool(event, session.tenant.id);

  await callService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(session.tenant.id)}/logo`,
    { method: "DELETE" },
    payload => logoRefResponseSchema.parse(payload),
  );

  forgetTenant(session.tenant.id);
  event.res.status = 204;
  return null;
});
