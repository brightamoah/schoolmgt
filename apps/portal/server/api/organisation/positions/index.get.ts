import { positionListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Organisation"],
    summary: "List staff positions",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");

  return identityRequest(
    event,
    session,
    { method: "GET", path: "organisation/positions" },
    payload => positionListResponseSchema.parse(payload),
  );
});
