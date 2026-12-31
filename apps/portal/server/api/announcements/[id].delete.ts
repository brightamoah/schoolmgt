import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Announcements"],
    summary: "Delete an announcement",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "announcements.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return announcementRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
