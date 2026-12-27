import { familyAbsenceListResponseSchema, idParamsSchema } from "@athena/contracts";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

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
