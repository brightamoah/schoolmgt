import { announcementResponseSchema, announcementWithTenantInputSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveAnnouncement } from "../../../../../utils/announcements";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Add an announcement",
    operationId: "createAnnouncement",
    responses: {
      200: { description: "Success" },
      404: { description: "LEVEL_NOT_FOUND or CLASS_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, announcementWithTenantInputSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, tx =>
    saveAnnouncement(tx, input.tenant_id, input));
  return announcementResponseSchema.parse({ data });
});
