import { checkDeviceRequestSchema, checkDeviceResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Authentication"],
    summary: "Ask whether a device has to remove what it keeps",
  },
});

/** Open to everybody: a cleared device has no session. Its random ID is all it can ask about. */
export default defineHandler(async (event) => {
  // A whole school often shares one internet address.
  await enforceRateLimit(event, "device-check", undefined, "bulk");
  const input = await readValidatedBody(event, checkDeviceRequestSchema.parse);
  const tenant = await resolveTenant(event);
  setToast(event, null);
  return callService(
    event,
    "IDENTITY",
    "/internal/v1/devices/check",
    {
      method: "POST",
      body: { ...input, tenant_id: tenant.id },
    },
    payload => checkDeviceResponseSchema.parse(payload),
  );
});
