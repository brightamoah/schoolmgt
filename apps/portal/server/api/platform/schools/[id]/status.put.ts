import { idParamsSchema, platformSchoolDetailsResponseSchema, setSchoolStatusRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Owner Console"],
    summary: "Change school tenant status",
  },
});

/** Other running copies of the portal notice within a minute (`resolveTenant` caches that long). */
export default defineHandler(async (event) => {
  const operator = requireOperator(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, setSchoolStatusRequestSchema.parse);

  const result = await consoleRequest(
    event,
    operator.sessionId,
    { method: "PUT", path: `schools/${encodeURIComponent(id)}/status`, body: input },
    payload => platformSchoolDetailsResponseSchema.parse(payload),
  );
  forgetTenant(id);
  setToast(event, input.status);
  return result;
});
