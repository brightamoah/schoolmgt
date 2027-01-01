import { okResponseSchema, saveDashboardLayoutRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Keep how you arranged your dashboard",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, saveDashboardLayoutRequestSchema.parse);
  // The cards moved while they were dragged, which says enough.
  setToast(event, null);
  return identityRequest(
    event,
    session,
    { method: "PUT", path: "account/dashboard", body: input },
    payload => okResponseSchema.parse(payload),
  );
});
