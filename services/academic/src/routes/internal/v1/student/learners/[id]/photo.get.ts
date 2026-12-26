import { idParamsSchema, learnerPhotoQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findLearnerPhoto } from "../../../../../../queries/student/learners";
import { getDatabase } from "../../../../../../utils/db";
import { sendPhoto } from "../../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Read a learner photo",
    description: "Returns the image. Callers decide who may see it.",
    operationId: "getLearnerPhoto",
    responses: {
      200: { description: "The image" },
      404: { description: "PHOTO_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, learnerPhotoQuerySchema.parse);
  const learner = await withTenant(getDatabase(event), tenantId, tx => findLearnerPhoto(tx, tenantId, id));
  return sendPhoto(event, learner?.photoRef ?? null, tenantId);
});
