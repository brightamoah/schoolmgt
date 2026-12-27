import { announcementResponseSchema, announcementWithTenantInputSchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { saveAnnouncement } from "../../../../../utils/announcements";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Change an announcement",
    operationId: "updateAnnouncement",
    responses: {
      200: { description: "Success" },
      404: { description: "ANNOUNCEMENT_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, announcementWithTenantInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    saveAnnouncement(tx, input.tenant_id, input, id));
  return announcementResponseSchema.parse({ data });
});
