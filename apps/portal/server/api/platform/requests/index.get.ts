import { schoolRequestListQuerySchema, schoolRequestListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "List school onboarding requests",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const query = await getValidatedQuery(event, schoolRequestListQuerySchema.parse);

  return consoleRequest(
    event,
    operator.sessionId,
    { method: "GET", path: "requests", query },
    payload => schoolRequestListResponseSchema.parse(payload),
  );
});
