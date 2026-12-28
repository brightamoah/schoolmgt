import { platformSchoolListQuerySchema, platformSchoolListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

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
