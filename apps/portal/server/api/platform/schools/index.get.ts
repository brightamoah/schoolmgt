import { platformSchoolListQuerySchema, platformSchoolListResponseSchema } from "@athena/contracts";
import { defineHandler, getValidatedQuery } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePlatformAdmin(event);
  const query = await getValidatedQuery(event, platformSchoolListQuerySchema.parse);

  return identityRequest(
    event,
    session,
    { method: "GET", path: "platform/schools", query },
    payload => platformSchoolListResponseSchema.parse(payload),
  );
});
