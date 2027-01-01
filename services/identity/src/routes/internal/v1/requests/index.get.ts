import { requestListWithSessionQuerySchema, staffRequestListResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery } from "nitro/h3";
import { listRequests } from "../../../../queries/workflow/requests";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor } from "../../../../utils/requestActor";
import { requestErrors, toRequests } from "../../../../utils/requests";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Requests of a school: mine, those that wait for me, or all",
    operationId: "listRequests",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await getValidatedQuery(event, requestListWithSessionQuerySchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const actor = await requireRequestActor(tx, input);
    if (input.box === "all" && !actor.managesRequests) throw requestErrors.notYours();
    const rows = await listRequests(tx, {
      tenantId: input.tenant_id,
      institutionId: input.institution_id,
      ...(input.box === "mine" && { requesterUserId: actor.id }),
      ...(input.box === "decide" && {
        waitingFor: [actor.id, ...actor.standsInFor],
      }),
    });
    const list = await toRequests(tx, input.tenant_id, rows, actor);
    // Standing in for somebody never includes your own request.
    return input.box === "decide"
      ? list.filter(item => item.can_decide)
      : list;
  });
  return staffRequestListResponseSchema.parse({ data });
});
