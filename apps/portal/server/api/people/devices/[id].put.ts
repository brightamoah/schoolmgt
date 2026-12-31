import { approveDeviceRequestSchema, idParamsSchema, memberDeviceResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Allow health notes on a device",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { health } = await readValidatedBody(event, approveDeviceRequestSchema.parse);
  const result = await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "people/devices/approve",
      body: { id, health },
    },
    payload => memberDeviceResponseSchema.parse(payload),
  );
  event.context.auditLabel = result.data.user_name;
  setToast(event, health
    ? ""
    : "stopped", {
    params: { name: result.data.user_name },
  });
  return result;
});
