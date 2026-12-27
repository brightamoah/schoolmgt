import {
  announcementRecipientsResponseSchema,
  emailAnnouncementRequestSchema,
  emailAnnouncementResponseSchema,
  idParamsSchema,
} from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

/** Emails the next guardians. The page repeats the call with `next` until it is null. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "announcements.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, emailAnnouncementRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);

  const { data } = await announcementRequest(
    event,
    session.tenant.id,
    { method: "POST", path: `/${encodeId(id)}/recipients`, body: input },
    payload => announcementRecipientsResponseSchema.parse(payload),
  );
  const accepted = await sendNotices(event, data.recipients.map(recipient => ({
    to: recipient.email,
    name: recipient.name,
    subject: data.title,
    heading: data.title,
    message: data.body,
    actionLabel: "Open the family page",
    path: "/family",
  })));
  const sent = accepted.filter(Boolean).length;
  const failed = accepted.length - sent;

  if (data.next) {
    setToast(event, null);
  }
  else if (data.recipients.length === 0 && !input.after) {
    setToast(event, "nobody", { kind: "warning" });
  }
  else if (failed > 0) {
    setToast(event, "failed", {
      kind: "warning",
      params: { failed },
    });
  }
  else {
    setToast(event, "sent");
  }
  return emailAnnouncementResponseSchema.parse({
    data: {
      title: data.title,
      sent,
      failed,
      next: data.next,
    },
  });
});
