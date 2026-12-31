import { declineSchoolRequestSchema, idParamsSchema, schoolRequestDeclinedResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Decline a school onboarding request",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, declineSchoolRequestSchema.parse);

  return consoleRequest(
    event,
    operator.sessionId,
    { method: "POST", path: `requests/${encodeURIComponent(id)}/decline`, body: input },
    payload => schoolRequestDeclinedResponseSchema.parse(payload),
  );
});
