import { announcementInputSchema, savedAnnouncementResponseSchema } from "@athena/contracts";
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
  assertOwnChange(input.change, session.user.id);

  const { data, repeated } = await announcementRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "",
      body: { ...input, actor_user_id: session.user.id },
    },
    payload => savedAnnouncementResponseSchema.parse(payload),
  );
  if (repeated) markRepeated(event);
  return { data };
});
