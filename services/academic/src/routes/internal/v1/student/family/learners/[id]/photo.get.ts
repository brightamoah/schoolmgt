import { familyPhotoQuerySchema, idParamsSchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findLearnerPhoto } from "../../../../../../../queries/student/learners";
import { getDatabase } from "../../../../../../../utils/db";
import { loadFamilyLearners } from "../../../../../../../utils/family";
import { sendPhoto } from "../../../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["family"],
    summary: "Photo of a learner linked to the account",
    operationId: "getFamilyLearnerPhoto",
    responses: {
      200: { description: "The image" },
      404: { description: "PHOTO_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event) => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId, user_id: userId } = await getValidatedQuery(event, familyPhotoQuerySchema.parse);
  const learner = await withTenant(getDatabase(event), tenantId, async (tx) => {
    const linked = (await loadFamilyLearners(tx, tenantId, userId)).some(item => item.id === id);
    return linked
      ? findLearnerPhoto(tx, tenantId, id)
      : null;
  });
  // The same answer for "no photo" and "not yours".
  return sendPhoto(event, learner?.photoRef ?? null, tenantId);
});
