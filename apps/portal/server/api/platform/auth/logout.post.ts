import { okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Sign out of the owner console",
  },
});

export default defineHandler(async (event) => {
  const { operator } = event.context;
  try {
    if (operator) {
      await consoleRequest(
        event,
        operator.sessionId,
        { method: "POST", path: "auth/logout" },
        payload => okResponseSchema.parse(payload),
      );
    }
  }
  finally {
    await clearUserSession(event);
  }
  return { ok: true };
});
