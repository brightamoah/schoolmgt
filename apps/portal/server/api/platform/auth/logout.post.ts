import { okResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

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
