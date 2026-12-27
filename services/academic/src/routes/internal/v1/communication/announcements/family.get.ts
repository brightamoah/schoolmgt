import { announcementListResponseSchema, familyAnnouncementsWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { loadFamilyAnnouncements } from "../../../../../utils/announcements";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Announcements a family may read",
    operationId: "listFamilyAnnouncements",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, familyAnnouncementsWithTenantQuerySchema.parse);
  const data = await withTenant(getDatabase(event), query.tenant_id, tx =>
    loadFamilyAnnouncements(tx, query.tenant_id, query.user_id, query.today));
  return announcementListResponseSchema.parse({ data });
});
