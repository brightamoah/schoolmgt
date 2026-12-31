import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Auth"],
    summary: "Sign out",
  },
});

export default defineHandler(async (event) => {
  const session = await getUserSession(event);

  if (session.sessionId && session.tenant) {
    forgetSessionCheck(session.sessionId);
    try {
      await callService(
        event,
        "IDENTITY",
        "/internal/v1/auth/logout",
        {
          method: "POST",
          body: { session_id: session.sessionId, tenant_id: session.tenant.id },
        },
        () => ({ ok: true }),
      );
    }
    catch {
      // The local cookie must still be cleared if the identity service is unavailable.
    }
  }

  await clearUserSession(event);
  return { ok: true };
});
