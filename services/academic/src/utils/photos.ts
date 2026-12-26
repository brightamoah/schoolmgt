import type { H3Event } from "nitro/h3";
import { learnerPhotoRefSchema } from "@athena/contracts";
import { fileObjectKey } from "@athena/platform";
import { HTTPError } from "nitro";
import { getBindings } from "./bindings";
import { notFound } from "./errors";

export function photoNotFound() {
  return notFound("PHOTO_NOT_FOUND", "This learner has no photo.");
}

export function getFiles(event: H3Event) {
  const bucket = getBindings(event).FILES;
  if (!bucket) {
    throw new HTTPError({
      status: 500,
      statusText: "FILE_STORAGE_NOT_CONFIGURED",
      message: "The FILES bucket is not bound to this service.",
    });
  }
  return bucket;
}

/** The object key of a learner's photo, only when it belongs to this tenant. */
export function photoObjectKey(ref: string | null, tenantId: string): string | null {
  return learnerPhotoRefSchema.safeParse(ref).success
    ? fileObjectKey(ref, tenantId)
    : null;
}

/** What browsers get instead of the reference: enough to notice a new photo, useless on its own. */
export function photoVersion(ref: string | null): string | null {
  return ref?.split("/").at(-1)?.slice(0, 8) ?? null;
}

export async function sendPhoto(event: H3Event, ref: string | null, tenantId: string) {
  const key = photoObjectKey(ref, tenantId);
  const file = key
    ? await getFiles(event).get(key)
    : null;
  if (!file) throw photoNotFound();
  event.res.headers.set("content-type", file.httpMetadata?.contentType ?? "application/octet-stream");
  return new Uint8Array(await file.arrayBuffer());
}
