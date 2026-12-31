import { memberParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Reset a member's two-factor authentication",
  },
});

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
