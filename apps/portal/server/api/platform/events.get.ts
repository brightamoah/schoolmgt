import { consoleEventListQuerySchema, consoleEventListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const operator = requireOperator(event, "owner");
  const query = await getValidatedQuery(event, consoleEventListQuerySchema.parse);

  return consoleRequest(
    event,
    operator.sessionId,
    { method: "GET", path: "events", query },
    payload => consoleEventListResponseSchema.parse(payload),
  );
});
