import { deviceStateResponseSchema, registerDeviceRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Say that this device keeps work for offline use",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, registerDeviceRequestSchema.parse);
  setToast(event, null);
  return identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "account/device",
      body: {
        ...input,
        user_agent: event.req.headers.get("user-agent")?.slice(0, 400) ?? null,
      },
    },
    payload => deviceStateResponseSchema.parse(payload),
  );
});
