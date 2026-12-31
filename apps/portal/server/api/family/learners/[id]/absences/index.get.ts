import { familyAbsenceListResponseSchema, idParamsSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Family"],
    summary: "List learner absence notices",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  return familyAbsenceRequest(
    event,
    session,
    id,
    { method: "GET" },
    payload => familyAbsenceListResponseSchema.parse(payload),
  );
});
