import { accountProfileResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Get signed-in user profile",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const query = new URLSearchParams({ tenant_id: session.tenant.id, session_id: session.sessionId });

  return callService(
    event,
    "IDENTITY",
    `/internal/v1/account/profile?${query}`,
    { method: "GET" },
    payload => accountProfileResponseSchema.parse(payload),
  );
});
