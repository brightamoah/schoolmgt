import { idParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Schedule"],
    summary: "Delete a school activity",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "schedule.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);

  return scheduleRequest(
    event,
    session.tenant.id,
    { method: "DELETE", path: `activities/${encodeId(id)}` },
    payload => okResponseSchema.parse(payload),
  );
});
