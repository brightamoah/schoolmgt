import { memberDeviceListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "List devices that keep work for offline use",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  return identityRequest(event, session, { method: "GET", path: "people/devices" }, payload => memberDeviceListResponseSchema.parse(payload));
});
