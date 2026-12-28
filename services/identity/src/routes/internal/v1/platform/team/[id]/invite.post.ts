import type { TeamMemberChangedResponse } from "@athena/contracts";
import { idParamsSchema, inviteTeamMemberWithSessionRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { findOperatorById } from "../../../../../../queries/platform/operators";
import {
  issuePasswordLink,
  recordConsoleEvent,
  requireOperator,
  sendTeamInvitation,
  toTeamMember,
} from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { teamMemberNotFound } from "../../../../../../utils/team";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Send a team member a new invitation",
    description: "Only until they chose a password; afterwards they use the forgotten password page themselves.",
    operationId: "inviteTeamMember",
    responses: {
      200: { description: "`invitation_sent` says whether the email left" },
      404: { description: "TEAM_MEMBER_NOT_FOUND" },
      409: { description: "TEAM_MEMBER_JOINED" },
    },
  },
});

export default defineHandler(async (event): Promise<TeamMemberChangedResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, inviteTeamMemberWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const owner = await requireOperator(db, input.session_id, "owner");

  const { member, token } = await withConsole(db, async (tx) => {
    const found = await findOperatorById(tx, id);
    if (!found) throw teamMemberNotFound();
    if (found.passwordHash) {
      throw new HTTPError({
        status: 409,
        statusText: "TEAM_MEMBER_JOINED",
        message: "This person already chose a password.",
      });
    }
    await recordConsoleEvent(event, tx, "member_invited", owner, `${found.name} (${found.email})`);
    return { member: found, token: await issuePasswordLink(tx, found.id, "invite") };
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
