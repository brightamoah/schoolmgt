import { deviceKeyResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  event.res.headers.set("cache-control", "no-store");
  return deviceKeyResponseSchema.parse({
    data: {
      user_id: session.user.id,
      key: await deviceKey(session.tenant.id, session.user.id),
    },
  });
});
