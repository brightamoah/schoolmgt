import { idParamsSchema, platformSchoolDetailsResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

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
