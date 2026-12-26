import type { RequestEvent } from "nuxt/server";
import { learnerPhotoResponseSchema } from "@athena/contracts";

/** Short, because access can be taken away: the browser asks again after this many seconds. */
const PHOTO_CACHE_SECONDS = 300;

function photoPath(path: string, tenantId: string, userId?: string) {
  const query = new URLSearchParams({ tenant_id: tenantId });
  if (userId) query.set("user_id", userId);
  return `/internal/v1/student/${path}/photo?${query}`;
}

/** `path` is `learners/<id>` for staff and `family/learners/<id>` (with the user) for families. */
export async function sendLearnerPhoto(event: RequestEvent, path: string, tenantId: string, userId?: string) {
  const response = await fetchService(event, "ACADEMIC", photoPath(path, tenantId, userId), { method: "GET" });
  return sendPrivateImage(event, response, PHOTO_CACHE_SECONDS);
}

/** Stores a new photo, or removes the current one when there is no file. */
export function changeLearnerPhoto(event: RequestEvent, tenantId: string, id: string, file: Uint8Array<ArrayBuffer> | null) {
  return callService(
    event,
    "ACADEMIC",
    photoPath(`learners/${encodeId(id)}`, tenantId),
    file
      ? { method: "PUT", file }
      : { method: "DELETE" },
    payload => learnerPhotoResponseSchema.parse(payload),
  );
}
