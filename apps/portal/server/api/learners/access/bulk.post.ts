import type { InviteGuardiansResponse } from "@athena/contracts";
import {
  emailSchema,
  guardianContactsResponseSchema,
  inviteGuardiansIdentityResponseSchema,
  inviteGuardiansRequestSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Grant family portal access in bulk",
  },
});

/** Invites many guardians at the addresses on their records. The emails go to the queue. */
export default defineHandler(async (event): Promise<InviteGuardiansResponse> => {
  const session = await requirePermission(event, "learners.manage");
  const input = await readValidatedBody(event, inviteGuardiansRequestSchema.parse);
  await requireInstitution(event, session.tenant.id, input.institution_id);
  await enforceRateLimit(event, "invite-family", session.user.id);

  const { data: contacts } = await studentRequest(
    event,
    session.tenant.id,
    {
      method: "POST",
      path: "family/contacts",
      body: { guardian_ids: input.guardian_ids },
    },
    payload => guardianContactsResponseSchema.parse(payload),
  );
  const refused: InviteGuardiansResponse["data"]["refused"] = [];
  const items = contacts.flatMap((contact) => {
    const email = emailSchema.safeParse(contact.email);
    if (contact.user_id || !email.success) {
      refused.push({
        subject_id: contact.id,
        name: contact.name,
        code: contact.user_id
          ? "ACCESS_ALREADY_LINKED"
          : "GUARDIAN_NO_EMAIL",
      });
      return [];
    }
    return [
      {
        subject_id: contact.id,
        name: contact.name,
        email: email.data,
        institution_ids: contact.institution_ids,
      },
    ];
  });

  let invited = 0;
  let linked = 0;
  if (items.length > 0) {
    const { data } = await callService(
      event,
      "IDENTITY",
      "/internal/v1/people/family-access-bulk",
      {
        method: "POST",
        body: {
          items,
          tenant_id: session.tenant.id,
          session_id: session.sessionId,
          app_url: getTenantAppUrl(event, await resolveTenant(event)),
        },
      },
      payload => inviteGuardiansIdentityResponseSchema.parse(payload),
    );
    invited = data.invited;
    linked = data.linked.length;
    refused.push(...data.refused);
    if (linked > 0) {
      await studentRequest(
        event,
        session.tenant.id,
        {
          method: "PUT",
          path: "family/accounts",
          body: { items: data.linked },
        },
        payload => payload,
      );
    }
  }

  const left = new Set(refused.map(item => item.subject_id));
  announceInvitations(event, contacts.filter(contact => !left.has(contact.id)).map(contact => contact.name), refused.length);
  return {
    data: { invited, linked, refused },
  };
});
