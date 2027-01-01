import { standInPageResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Who decides for me while I am away",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  return identityRequest(event, session, { method: "GET", path: "requests/stand-in" }, payload => standInPageResponseSchema.parse(payload));
});
