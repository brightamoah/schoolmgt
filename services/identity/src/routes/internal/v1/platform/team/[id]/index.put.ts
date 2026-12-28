import type { TeamMemberChangedResponse } from "@athena/contracts";
import { idParamsSchema, updateTeamMemberWithSessionRequestSchema } from "@athena/contracts";
import { withConsole } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedRouterParams, readValidatedBody } from "nitro/h3";
import { lockOwners, setOperatorRole } from "../../../../../../queries/platform/operators";
import { recordConsoleEvent, requireFreshCode, requireOperator, toTeamMember } from "../../../../../../utils/console";
import { getDatabase } from "../../../../../../utils/db";
import { requireStillOwner, teamMemberNotFound, teamSelfChange } from "../../../../../../utils/team";

defineRouteMeta({
  openAPI: {
    tags: ["console"],
    summary: "Change what a team member may do",
    operationId: "updateTeamMember",
    responses: {
      200: { description: "Changed" },
      400: { description: "CODE_INVALID" },
      403: { description: "FORBIDDEN: only owners" },
      404: { description: "TEAM_MEMBER_NOT_FOUND" },
      409: { description: "TEAM_SELF_CHANGE" },
    },
  },
});

export default defineHandler(async (event): Promise<TeamMemberChangedResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, updateTeamMemberWithSessionRequestSchema.parse);
  const db = getDatabase(event);
  const owner = await requireOperator(db, input.session_id, "owner");
  if (id === owner.id) throw teamSelfChange();
  await requireFreshCode(event, db, owner, input.code);

  const member = await withConsole(db, async (tx) => {
    requireStillOwner(await lockOwners(tx), owner.id);
    const changed = await setOperatorRole(tx, id, input.role);
    if (!changed) throw teamMemberNotFound();
    await recordConsoleEvent(event, tx, "member_role_changed", owner, `${changed.name}: ${changed.role}`);
    return changed;
  });
  return {
    data: toTeamMember(member),
    invitation_sent: null,
  };
});
