import { idParamsSchema, inviteSchoolAdminRequestSchema, platformSchoolChangedResponseSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePlatformAdmin(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, inviteSchoolAdminRequestSchema.parse);
  await enforceRateLimit(event, "platform-school", session.user.id);

  return answerSchoolChange(event, await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: `platform/schools/${encodeURIComponent(id)}/invite`,
      body: {
        ...input,
        app_url: getTenantAppUrl(event, await resolveTenant(event)),
      },
    },
    payload => platformSchoolChangedResponseSchema.parse(payload),
  ));
});
