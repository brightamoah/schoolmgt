import { okResponseSchema, schoolRequestInputSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Submit a school onboarding request",
  },
});

/** Public form on the system's own address: a school asks to join. */
export default defineHandler(async (event) => {
  requireSystemAddress(event);
  const input = await readValidatedBody(event, schoolRequestInputSchema.parse);
  await enforceRateLimit(event, "school-request", input.admin_email);
  await requireHumanCheck(event, "school-request");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/requests",
    {
      method: "POST",
      body: {
        ...input,
        app_url: getSystemUrl(event),
      },
    },
    payload => okResponseSchema.parse(payload),
  );
});
