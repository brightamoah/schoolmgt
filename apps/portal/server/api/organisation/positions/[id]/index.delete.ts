import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "Delete a staff position",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return identityRequest(
    event,
    session,
    { method: "DELETE", path: `organisation/positions/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
