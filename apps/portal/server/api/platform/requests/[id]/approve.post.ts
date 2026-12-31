import { approveSchoolRequestSchema, idParamsSchema, platformSchoolChangedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Approve a school onboarding request",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, approveSchoolRequestSchema.parse);
  await enforceRateLimit(event, "platform-school", operator.id);

  return answerSchoolChange(event, await consoleRequest(
    event,
    operator.sessionId,
    {
      method: "POST",
      path: `requests/${encodeURIComponent(id)}/approve`,
      body: {
        ...input,
        app_url: getSystemUrl(event),
      },
    },
    payload => platformSchoolChangedResponseSchema.parse(payload),
  ));
});
