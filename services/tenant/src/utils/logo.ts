import type { StoredImageType } from "@athena/platform";
import type { H3Event } from "nitro/h3";
import { logoRefSchema } from "@athena/contracts";
import { fileObjectKey, newImageRef } from "@athena/platform";
import { HTTPError } from "nitro";
import { getBindings } from "./bindings";

export function newLogoRef(tenantId: string, type: StoredImageType): string {
  return newImageRef(tenantId, "branding", type);
}

/** The stored reference, or null when it is missing or in the old embedded-image format. */
export function readLogoRef(value: string | null): string | null {
  return logoRefSchema.safeParse(value).success
    ? value
    : null;
}

/** The object key, only when the reference belongs to this tenant. */
export function logoObjectKey(ref: string | null, tenantId: string): string | null {
  return fileObjectKey(readLogoRef(ref), tenantId);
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

export function logoNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "LOGO_NOT_FOUND",
    message: "This institution has no logo.",
  });
}
