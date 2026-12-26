import { positionListResponseSchema } from "@athena/contracts";
import { defineHandler } from "nuxt/server";

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");

  return identityRequest(
    event,
    session,
    { method: "GET", path: "organisation/positions" },
    payload => positionListResponseSchema.parse(payload),
  );
});
