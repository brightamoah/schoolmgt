import { allowedModulesRequestSchema, idParamsSchema, platformSchoolDetailsResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Choose what a customer may use",
  },
});

/** Other running copies of the portal notice within a minute (`listTenantInstitutions` caches that long). */
export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, allowedModulesRequestSchema.parse);

  const result = await consoleRequest(
    event,
    operator.sessionId,
    { method: "PUT", path: `schools/${encodeURIComponent(id)}/modules`, body: input },
    payload => platformSchoolDetailsResponseSchema.parse(payload),
  );
  forgetInstitutions(id);
  return result;
});
