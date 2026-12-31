import { refusedChangeListResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["People"],
    summary: "List changes from devices that were refused",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "people.manage");
  return identityRequest(event, session, { method: "GET", path: "people/devices/refused" }, payload => refusedChangeListResponseSchema.parse(payload));
});
