import { announcementListResponseSchema, announcementListWithTenantQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listAnnouncements } from "../../../../../queries/communication/announcements";
import { toAnnouncement } from "../../../../../utils/announcements";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Announcements of a school",
    operationId: "listAnnouncements",
    responses: {
      200: { description: "Success" },
    },
  },
});

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, announcementListWithTenantQuerySchema.parse);
  const rows = await withTenant(getDatabase(event), query.tenant_id, tx =>
    listAnnouncements(tx, query.tenant_id, query.institution_id, {
      today: query.today,
      includeEnded: query.include_ended,
    }));
  return announcementListResponseSchema.parse({
    data: rows.map(toAnnouncement),
  });
});
