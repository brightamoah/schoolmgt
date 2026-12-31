import { okResponseSchema, settleRefusedRequestSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Account"],
    summary: "Say that a refused change was sent or discarded",
  },
});

export default defineHandler(async (event) => {
  const session = await requireAuthenticatedSession(event);
  const input = await readValidatedBody(event, settleRefusedRequestSchema.parse);
  setToast(event, null);
  return identityRequest(
    event,
    session,
    { method: "POST", path: "account/refused-settled", body: input },
    payload => okResponseSchema.parse(payload),
  );
});
