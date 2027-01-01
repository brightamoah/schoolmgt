import { saveStandInSchema, standInPageResponseSchema } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { defineHandler, readValidatedBody } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Requests"],
    summary: "Choose who decides for me while I am away",
  },
});

export default defineHandler(async (event) => {
  const session = await requirePermission(event, "organisation.view");
  const input = await readValidatedBody(event, saveStandInSchema.parse);
  setToast(event, input.stand_in
    ? ""
    : "ended");
  return identityRequest(
    event,
    session,
    { method: "PUT", path: "requests/stand-in", body: input },
    payload => standInPageResponseSchema.parse(payload),
  );
});
