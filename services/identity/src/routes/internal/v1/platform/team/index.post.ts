import type { TeamMemberChangedResponse } from "@athena/contracts";
import { addTeamMemberWithSessionRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { createOperator } from "../../../../../queries/platform/operators";
import {
  issuePasswordLink,
  recordConsoleEvent,
  requireFreshCode,
  requireOperator,
  sendTeamInvitation,
  toTeamMember,
} from "../../../../../utils/console";
import { getDatabase } from "../../../../../utils/db";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Give somebody access to the owner console",
    operationId: "addTeamMember",
    responses: {
      200: { description: "Added; `invitation_sent` says whether the email left" },
      400: { description: "CODE_INVALID" },
      403: { description: "FORBIDDEN: only owners" },
      409: { description: "TEAM_MEMBER_EXISTS" },
    },
  },
});

export default defineHandler(async (event): Promise<TeamMemberChangedResponse> => {
  const input = await readValidatedBody(event, addTeamMemberWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const owner = await requireOperator(db, input.session_id, "owner");
  await requireFreshCode(event, db, owner, input.code);

  const { member, token } = await withConsole(db, async (tx) => {
    const created = await createOperator(tx, { name: input.name, email: input.email, role: input.role });
    if (!created) {
      throw new HTTPError({
        status: 409,
        statusText: "TEAM_MEMBER_EXISTS",
        message: "This person already has access.",
      });
    }
    await recordConsoleEvent(event, tx, "member_invited", owner, `${created.name} (${created.email})`);
    return { member: created, token: await issuePasswordLink(tx, created.id, "invite") };
  });

  const sent = token !== null && await sendTeamInvitation(event, {
    member,
    token,
    appUrl: input.app_url,
    inviterName: owner.name,
  });
  return {
    data: toTeamMember(member),
    invitation_sent: sent,
  };
});
