import { deviceKeyResponseSchema, mayWorkOffline } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { createError, defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Get offline device encryption key",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  if (!mayWorkOffline(session.user)) {
    throw createError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "Your account does not have access to this.",
    });
  }
  // Paths under `/api/account/` stay open while somebody sets up two-step sign-in; this one must not.
  if (session.user.twoFactorSetup) {
    throw createError({
      status: 403,
      statusText: "TWO_FACTOR_SETUP_REQUIRED",
      message: "Your school requires two-step sign-in. Set it up on the security page first.",
    });
  }
  event.res.headers.set("cache-control", "no-store");
  return deviceKeyResponseSchema.parse({
    data: {
      user_id: session.user.id,
      ...await deviceKeys(session.tenant.id, session.user.id),
    },
  });
});
