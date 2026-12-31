import { familyAbsenceParamsSchema, okResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "Cancel a family absence notice",
  },
});

/** Withdraws a request the school has not answered yet. */
export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id, absence } = await getValidatedRouterParams(event, familyAbsenceParamsSchema.parse);
  return familyAbsenceRequest(
    event,
    session,
    id,
    { method: "DELETE", path: `/${encodeId(absence)}` },
    payload => okResponseSchema.parse(payload),
  );
});
