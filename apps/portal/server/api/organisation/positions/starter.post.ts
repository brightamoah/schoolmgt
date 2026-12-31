import { positionListResponseSchema, starterPositionsRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "Create starter organisation positions",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.manage");
  const input = await readValidatedBody(event, starterPositionsRequestSchema.parse);

  return identityRequest(
    event,
    session,
    { method: "POST", path: "organisation/positions/starter", body: input },
    payload => positionListResponseSchema.parse(payload),
  );
});
