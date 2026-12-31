import { consoleEventListQuerySchema, consoleEventListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "List owner console activity events",
  },
});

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
