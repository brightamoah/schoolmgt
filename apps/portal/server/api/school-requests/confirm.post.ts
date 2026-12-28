import { confirmSchoolRequestSchema, schoolRequestConfirmedResponseSchema } from "@athena/contracts";
import { defineHandler, readValidatedBody } from "nuxt/server";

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
