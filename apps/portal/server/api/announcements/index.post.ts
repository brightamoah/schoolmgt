import { announcementInputSchema, announcementResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Announcements"],
    summary: "Create an announcement",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "announcements.manage");
  const input = await readValidatedBody(event, announcementInputSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  return announcementRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => announcementResponseSchema.parse(payload),
  );
});
