import type { InvitationListWithMailResponse } from "@athena/contracts";
import {
  invitationListQuerySchema,
  invitationListResponseSchema,
  invitationListWithMailResponseSchema,
  latestMailResponseSchema,
} from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "List invitations",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.view");
  const input = await getValidatedQuery(event, invitationListQuerySchema.parse);

  const query = new URLSearchParams({
    tenant_id: session.tenant.id,
    session_id: session.sessionId,
    include_closed: input.include_closed,
  });

  const list = await callService(
    event,
    "IDENTITY",
    `/internal/v1/people/invitations?${query}`,
    { method: "GET" },
    payload => invitationListResponseSchema.parse(payload),
  );
  const open = list.data.filter(item => item.status === "pending" || item.status === "expired");
  if (open.length === 0) return { ...list, mail: {} } satisfies InvitationListWithMailResponse;

  // Only an extra: the invitations are shown even when the email service does not answer.
  const emails = await callService(
    event,
    "NOTIFICATION",
    "/internal/v1/mail/latest",
    {
      method: "POST",
      body: {
        tenant_id: session.tenant.id,
        template: "invitation",
        recipients: [
          ...new Set(open.map(item => item.email)),
        ],
      },
    },
    payload => latestMailResponseSchema.parse(payload).data,
  ).catch((error: unknown) => {
    console.error("[portal] the state of invitation emails could not be read", error);
    return [];
  });
  const byAddress = new Map(emails.map(({ recipient, ...progress }) => [recipient, progress]));
  return invitationListWithMailResponseSchema.parse({
    ...list,
    mail: Object.fromEntries(open.flatMap((item) => {
      const progress = byAddress.get(item.email);
      return progress
        ? [
            [item.id, progress],
          ]
        : [];
    })),
  });
});
