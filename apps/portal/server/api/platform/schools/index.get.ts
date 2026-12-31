import { platformSchoolListQuerySchema, platformSchoolListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "List all schools on the platform",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const query = await getValidatedQuery(event, platformSchoolListQuerySchema.parse);

  return consoleRequest(
    event,
    operator.sessionId,
    { method: "GET", path: "schools", query },
    payload => platformSchoolListResponseSchema.parse(payload),
  );
});
