import { idParamsSchema, okResponseSchema, tenantScopeSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { deleteAnnouncement } from "../../../../../queries/communication/announcements";
import { getDatabase } from "../../../../../utils/db";
import { announcementErrors } from "../../../../../utils/errors";

defineRouteMeta({
  openAPI: {
    tags: ["communication"],
    summary: "Delete an announcement",
    operationId: "deleteAnnouncement",
    responses: {
      200: { description: "Success" },
      404: { description: "ANNOUNCEMENT_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, tenantScopeSchema.parse);
  if (!await withTenant(getDatabase(event), tenantId, tx => deleteAnnouncement(tx, tenantId, id))) {
    throw announcementErrors.notFound();
  }
  return okResponseSchema.parse({ ok: true });
});
