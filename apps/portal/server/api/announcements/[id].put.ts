import { announcementInputSchema, announcementResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Announcements"],
    summary: "Update an announcement",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "announcements.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, announcementInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return announcementRequest(
    event,
    session.tenant.id,
    {
      method: "PUT",
      path: `/${encodeId(id)}`,
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => announcementResponseSchema.parse(payload),
  );
});
