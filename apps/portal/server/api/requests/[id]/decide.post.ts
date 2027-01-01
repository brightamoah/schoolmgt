import { decideRequestSchema, idParamsSchema, localDate, savedRequestResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Approve or decline a request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await readValidatedBody(event, decideRequestSchema.parse);

  const result = await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: `requests/${encodeId(id)}/decide`,
      body: {
        ...input,
        today: localDate("UTC"),
      },
    },
    payload => savedRequestResponseSchema.parse(payload),
  );
  setToast(event, input.approve
    ? "approved"
    : "declined", {
    params: { name: result.data.title },
  });
  return answerRequest(event, session.tenant.id, result);
});
