import { idParamsSchema, memberDeviceResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "Clear a device",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const result = await identityRequest(
    event,
    session,
    {
      method: "POST",
      path: "people/devices/clear",
      body: { id },
    },
    payload => memberDeviceResponseSchema.parse(payload),
  );
  event.context.auditLabel = result.data.user_name;
  setToast(event, "", {
    params: { name: result.data.user_name },
  });
  return result;
});
