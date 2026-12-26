import { idParamsSchema, platformSchoolDetailsResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePlatformAdmin(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return identityRequest(
    event,
    session,
    { method: "GET", path: `platform/schools/${encodeURIComponent(id)}` },
    payload => platformSchoolDetailsResponseSchema.parse(payload),
  );
});
