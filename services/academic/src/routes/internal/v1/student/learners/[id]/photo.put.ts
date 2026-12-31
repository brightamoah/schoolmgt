import type { LearnerPhotoResponse } from "@athena/contracts";
import { changeWithActorQuerySchema, idParamsSchema, PHOTO_MAX_BYTES } from "@athena/contracts";
import { withTenant } from "@athena/database";
import { detectImageType, newImageRef } from "@athena/platform";
import { defineHandler, defineRouteMeta, HTTPError } from "nitro";
import { getValidatedQuery, getValidatedRouterParams } from "nitro/h3";
import { findLearnerPhoto, replaceLearnerPhoto } from "../../../../../../queries/student/learners";
import { isRepeated } from "../../../../../../utils/changes";
import { getDatabase } from "../../../../../../utils/db";
import { studentErrors } from "../../../../../../utils/errors";
import { getFiles, photoObjectKey, photoVersion } from "../../../../../../utils/photos";

defineRouteMeta({
  openAPI: {
    tags: ["student"],
    summary: "Replace a learner photo",
    description: "The body is the image itself. Stored in the private bucket; the database keeps the reference.",
    operationId: "putLearnerPhoto",
    responses: {
      200: { description: "Photo stored" },
      404: { description: "LEARNER_NOT_FOUND" },
      413: { description: "PHOTO_TOO_LARGE" },
      415: { description: "PHOTO_TYPE_INVALID" },
    },
  },
});

export default defineHandler(async (event): Promise<LearnerPhotoResponse> => {
  const { id } = await getValidatedRouterParams(event, idParamsSchema.parse);
  const input = await getValidatedQuery(event, changeWithActorQuerySchema.parse);
  const tenantId = input.tenant_id;
  const bytes = new Uint8Array(await event.req.arrayBuffer());

  if (bytes && bytes.byteLength > PHOTO_MAX_BYTES) {
    throw new HTTPError({
      status: 413,
      statusText: "PHOTO_TOO_LARGE",
      message: "The photo must be 256 KB or smaller.",
    });
  }
  const type = bytes
    ? detectImageType(bytes)
    : null;
  if (!bytes || !type) {
    throw new HTTPError({
      status: 415,
      statusText: "PHOTO_TYPE_INVALID",
      message: "Upload a PNG, JPEG or WebP image.",
    });
  }

  const files = getFiles(event);
  const ref = newImageRef(tenantId, "learners", type);
  const key = photoObjectKey(ref, tenantId)!;
  await files.put(key, new Uint8Array(bytes), {
    httpMetadata: { contentType: type },
  });

  // The file goes first so the database never points at a missing one; undo it if saving fails.
  const previous = await withTenant(getDatabase(event), tenantId, async (tx) => {
    if (await isRepeated(tx, tenantId, "learner_photo", input, id)) {
      return { photoRef: (await findLearnerPhoto(tx, tenantId, id))?.photoRef ?? null, repeated: true };
    }
    const replaced = await replaceLearnerPhoto(tx, tenantId, id, ref);
    return replaced && { ...replaced, repeated: false };
  })
    .catch(async (error) => {
      await files.delete(key);
      throw error;
    });
  if (!previous) {
    await files.delete(key);
    throw studentErrors.learnerNotFound();
  }
  // The photo of the first time counts, or a newer one: this copy is not needed.
  if (previous.repeated) {
    await files.delete(key);
    return {
      data: {
        photo_version: photoVersion(previous.photoRef),
      },
    };
  }

  const oldKey = photoObjectKey(previous.photoRef, tenantId);
  if (oldKey) await files.delete(oldKey).catch(error => console.error("[academic] old photo not deleted", error));

  return {
    data: {
      photo_version: photoVersion(ref),
    },
  };
});
