import { emailAnnouncementRequestSchema, emailAnnouncementResponseSchema, idParamsSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

/** Starts emailing every guardian the announcement is for. The emails go out in the background. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "announcements.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, emailAnnouncementRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  const tenant = await resolveTenant(event);

  const answer = await announcementRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: `/${encodeId(id)}/email`,
      body: {
        ...input,
        tenant_name: tenant.name,
        app_url: getTenantAppUrl(event, tenant),
      },
    },
    payload => emailAnnouncementResponseSchema.parse(payload),
  );
  const { recipients } = answer.data;
  if (recipients === 0) {
    setToast(event, "nobody", { kind: "warning" });
  }
  else {
    setToast(event, "sent", {
      params: { recipients },
    });
  }
  return answer;
});
