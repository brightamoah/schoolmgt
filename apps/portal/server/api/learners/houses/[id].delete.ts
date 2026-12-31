import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Delete a house",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return studentRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `houses/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
