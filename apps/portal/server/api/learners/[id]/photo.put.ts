import { idParamsSchema, PHOTO_MAX_BYTES } from "@athena/contracts";
import { defineRouteMeta } from "nitro";
import { getValidatedRouterParams } from "nitro/h3";
import { defineHandler } from "nuxt/server";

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
  return changeLearnerPhoto(event, session.tenant.id, id, await readImageBody(event, "PHOTO", PHOTO_MAX_BYTES));
});
