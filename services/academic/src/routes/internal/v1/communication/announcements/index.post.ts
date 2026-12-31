import { announcementWithTenantInputSchema, savedAnnouncementResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { loadAnnouncement, saveAnnouncement } from "../../../../../utils/announcements";
import { isRepeated } from "../../../../../utils/changes";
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
  const result = await withTenant(getDatabase(event), input.tenant_id, async tx =>
    input.id && await isRepeated(tx, input.tenant_id, "announcement", input, input.id)
      ? { data: await loadAnnouncement(tx, input.tenant_id, input.id), repeated: true }
      : { data: await saveAnnouncement(tx, input.tenant_id, input), repeated: false });
  return savedAnnouncementResponseSchema.parse(result);
});
