import { LOGO_MAX_BYTES, logoRefResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

/** The body is the image itself, so there is no JSON schema; tenant-service checks the actual bytes. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "settings.manage");

  const file = await readImageBody(event, "LOGO", LOGO_MAX_BYTES);
  await callService(
    event,
    "TENANT",
    `/internal/v1/tenants/${encodeURIComponent(session.tenant.id)}/logo`,
    {
      method: "PUT",
      file,
    },
    payload => logoRefResponseSchema.parse(payload),
  );

  forgetTenant(session.tenant.id);
  event.res.status = 204;
  return null;
});
