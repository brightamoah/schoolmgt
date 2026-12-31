import { okResponseSchema, reportRefusedRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Report a change from this device that was refused",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, reportRefusedRequestSchema.parse);
  if (input.institution_id) await requireInstitution(event, session.tenant.id, input.institution_id);
  setToast(event, null);
  return identityRequest(
    event,
    session,
    { method: "POST", path: "account/refused", body: input },
    payload => okResponseSchema.parse(payload),
  );
});
