import type { RequestEvent } from "nuxt/server";
import { imageContentTypeSchema } from "@athena/contracts";
import { createError, getRequestHeader } from "nuxt/server";

/**
 * Reads an uploaded image. Refuses by the declared type and size before reading the body into
 * memory; the owning service then checks the actual bytes.
 */
export async function readImageBody(event: RequestEvent, kind: "LOGO" | "PHOTO", maxBytes: number) {
  if (!imageContentTypeSchema.safeParse(getRequestHeader(event, "content-type")).success) {
    throw createError({
      status: 415,
      statusText: `${kind}_TYPE_INVALID`,
      message: "Upload a PNG, JPEG or WebP image.",
    });
  }
  const size = Number(getRequestHeader(event, "content-length"));
  if (!(size > 0 && size <= maxBytes)) {
    throw createError({
      status: 413,
      statusText: `${kind}_TOO_LARGE`,
      message: `The image must be ${maxBytes / 1024} KB or smaller.`,
    });
  }
  return new Uint8Array(await event.req.arrayBuffer());
}

/** Passes a private image on to the browser. Check access first. */
export async function sendPrivateImage(event: RequestEvent, response: Response, maxAgeSeconds: number) {
  const headers = {
    "content-type": imageContentTypeSchema.parse(response.headers.get("content-type")),
    "cache-control": `private, max-age=${maxAgeSeconds}`,
    "content-security-policy": "default-src 'none'",
    "cross-origin-resource-policy": "same-origin",
  };
  for (const [name, value] of Object.entries(headers)) event.res.headers.set(name, value);
  return new Uint8Array(await response.arrayBuffer());
}
