import type { LearnerPhotoResponse } from "@athena/contracts";
import { idParamsSchema, learnerPhotoQuerySchema } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { defineHandler, defineRouteMeta } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { replaceLearnerPhoto } from "../../../../../../queries/student/learners";
import { getDatabase } from "../../../../../../utils/db";
import { studentErrors } from "../../../../../../utils/errors";
import { getFiles, photoObjectKey } from "../../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Remove a learner photo",
    description: "Clears the reference and deletes the stored file.",
    operationId: "deleteLearnerPhoto",
    responses: {
      200: { description: "Photo removed" },
      404: { description: "LEARNER_NOT_FOUND" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerPhotoResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const { tenant_id: tenantId } = await getValidatedQuery(event, learnerPhotoQuerySchema.parse);
  const files = getFiles(event);

  const previous = await withTenant(getDatabase(event), tenantId, tx => replaceLearnerPhoto(tx, tenantId, id, null));
  if (!previous) throw studentErrors.learnerNotFound();

  const key = photoObjectKey(previous.photoRef, tenantId);
  if (key) await files.delete(key);

  return {
    data: { photo_version: null },
  };
});
