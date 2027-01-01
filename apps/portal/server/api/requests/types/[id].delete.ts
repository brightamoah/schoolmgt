import { idParamsSchema, requestTypeResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Delete a kind of request",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "requests.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const result = await identityRequest(
    event,
    session,
    { method: "DELETE", path: `requests/types/${encodeId(id)}` },
    payload => requestTypeResponseSchema.parse(payload),
  );
  // One that was used is only switched off.
  if (!result.data.active) setToast(event, "off");
  return result;
});
