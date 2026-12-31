import {
  announcementListQuerySchema,
  announcementListResponseSchema,
  announcementPageResponseSchema,
  hasPermission,
  mailBatchesResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Announcements"],
    summary: "List announcements",
  },
});

/** For staff. Those who write announcements also see the ones that ended. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "academics.view");
  const query = await getValidatedQuery(event, announcementListQuerySchema.parse);
  const institution = await requireInstitution(event, session.tenant.id, query.institution_id);
  const canWrite = hasPermission(session.user.permissions, "announcements.manage");

  const list = await announcementRequest(
    event,
    session.tenant.id,
    {
      method: "GET",
      path: "",
      query: {
        institution_id: institution.id,
        today: schoolToday(institution),
        include_ended: String(canWrite),
      },
    },
    payload => announcementListResponseSchema.parse(payload),
  );
  const emailed = canWrite
    ? list.data.filter(item => item.emailed_at).map(item => item.id)
    : [];
  if (emailed.length === 0) return announcementPageResponseSchema.parse(list);

  // Only an extra: the announcements are shown even when the email service does not answer.
  const emails = await callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/batches",
    {
      method: "POST",
      body: { tenant_id: session.tenant.id, batch_ids: emailed },
    },
    payload => mailBatchesResponseSchema.parse(payload).data,
  ).catch((error: unknown) => {
    console.error("[portal] the state of announcement emails could not be read", error);
    return {};
  });
  return announcementPageResponseSchema.parse({ ...list, emails });
});
