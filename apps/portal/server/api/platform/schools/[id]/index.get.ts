import { idParamsSchema, platformSchoolDetailsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Get school tenant details",
  },
});

export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return consoleRequest(
    event,
    operator.sessionId,
    { method: "GET", path: `schools/${encodeURIComponent(id)}` },
    payload => platformSchoolDetailsResponseSchema.parse(payload),
  );
});
