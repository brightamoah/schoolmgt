import { confirmSchoolRequestSchema, schoolRequestConfirmedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Tenant & Public"],
    summary: "Confirm a school onboarding request",
  },
});

export default defineHandler(async (event) => {
  requireSystemAddress(event);
  const input = await readValidatedBody(event, confirmSchoolRequestSchema.parse);
  await enforceRateLimit(event, "school-request-confirm");

  return callService(
    event,
    "IDENTITY",
    "/internal/v1/platform/requests/confirm",
    {
      method: "POST",
      body: {
        ...input,
        console_url: getConsoleUrl(event),
      },
    },
    payload => schoolRequestConfirmedResponseSchema.parse(payload),
  );
});
