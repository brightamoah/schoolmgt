import { memberParamsSchema, okResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

/** For someone who lost their phone and their recovery codes. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { user_id: userId } = await getValidatedRouterParams(event, memberParamsSchema.parse);

  const result = await identityRequest(
    event,
    session,
    { method: "DELETE", path: `people/members/${encodeId(userId)}/two-factor` },
    payload => okResponseSchema.parse(payload),
  );
  forgetUserSessionChecks(userId);
  return result;
});
