import { schoolRequestListQuerySchema, schoolRequestListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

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
