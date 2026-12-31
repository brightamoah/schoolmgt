import { changeQuerySchema, idParamsSchema, PHOTO_MAX_BYTES } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler, getValidatedQuery } from "nuxt/server";

defineRouteMeta({
  openAPI: {
    tags: ["Learners"],
    summary: "Upload learner photo",
  },
});

/** The body is the image itself, so there is no JSON schema; academic-service checks the actual bytes. */
export default defineHandler(async (event) => {
  const session = await requirePermission(event, "learners.manage");
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const change = await getValidatedQuery(event, changeQuerySchema.parse);
  assertOwnChange(change, session.user.id);
  const file = await readImageBody(event, "PHOTO", PHOTO_MAX_BYTES);
  return changeLearnerPhoto(event, session, id, file, change);
});
