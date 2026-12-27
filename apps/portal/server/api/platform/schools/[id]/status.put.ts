import { idParamsSchema, platformSchoolDetailsResponseSchema, setSchoolStatusRequestSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

/** Other running copies of the portal notice within a minute (`resolveTenant` caches that long). */
export default defineHandler(async (event) => {
  const session = await requirePlatformAdmin(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, setSchoolStatusRequestSchema.parse);

  const result = await identityRequest(
    event,
    session,
    { method: "PUT", path: `platform/schools/${encodeURIComponent(id)}/status`, body: input },
    payload => platformSchoolDetailsResponseSchema.parse(payload),
  );
  forgetTenant(id);
  setToast(event, input.status);
  return result;
});
