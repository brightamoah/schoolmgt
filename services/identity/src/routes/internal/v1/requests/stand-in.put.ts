import { saveStandInWithSessionSchema, standInPageResponseSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { readValidatedBody } from "nitro/h3";
import { saveStandIn } from "../../../../queries/workflow/requests";
import { getDatabase } from "../../../../utils/db";
import { requireRequestActor } from "../../../../utils/requestActor";
import { requestErrors } from "../../../../utils/requests";
import { loadStandIn } from "../../../../utils/standIns";

defineRouteMeta({
  openAPI: {
    tags: ["requests"],
    summary: "Choose who decides for me while I am away",
    operationId: "saveStandIn",
    responses: {
      200: { description: "Success" },
      401: { description: "Session is invalid" },
    },
  },
});

export default defineHandler(async (event) => {
  const input = await readValidatedBody(event, saveStandInWithSessionSchema.parse);
  const data = await withTenant(getDatabase(event), input.tenant_id, async (tx) => {
    const actor = await requireRequestActor(tx, input);
    const colleagues = (await loadStandIn(tx, input.tenant_id, actor.id)).people;
    const chosen = input.stand_in;
    if (chosen && !colleagues.some(person => person.id === chosen.user_id)) throw requestErrors.personNotFound();
    await saveStandIn(tx, input.tenant_id, actor.id, chosen && {
      standInUserId: chosen.user_id,
      startsOn: chosen.starts_on,
      endsOn: chosen.ends_on,
    });
    return loadStandIn(tx, input.tenant_id, actor.id);
  });
  return standInPageResponseSchema.parse({ data });
});
