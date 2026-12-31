import type { R2Bucket } from "@cloudflare/workers-types";
import type { H3Event } from "nitro/h3";
import type { Jpeg } from "./pdf/jpeg";
import { Buffer } from "node:buffer";
import { getBindings } from "./bindings";
import { readJpeg } from "./pdf/jpeg";

const folder = (tenantId: string) => `tenants/${tenantId}/mail/`;

/**
 * Keeps the logo for the documents of this request and returns its key. The name comes from the content, so
 * sending again never adds a second copy. An unusable logo is left out: the document matters more.
 */
export async function saveMailLogo(event: H3Event, tenantId: string, base64: string): Promise<string | null> {
  const files = getBindings(event).FILES;
  const picture = readJpeg(Buffer.from(base64, "base64"));
  if (!files || !picture) return null;
  try {
    const digest = await crypto.subtle.digest("SHA-256", picture.bytes as BufferSource);
    const key = `${folder(tenantId)}${Buffer.from(digest).toString("hex")}.jpg`;
    await files.put(key, picture.bytes, {
      httpMetadata: { contentType: "image/jpeg" },
    });
    return key;
  }
  catch (error) {
    console.error("[notification] the logo could not be saved", error);
    return null;
  }
}

/** Null when it is missing or belongs to another school. A fault is thrown, so the email is tried again. */
export async function loadMailLogo(files: R2Bucket | undefined, tenantId: string, key: string): Promise<Jpeg | null> {
  if (!files || !key.startsWith(folder(tenantId))) return null;
  const file = await files.get(key);
  return file
    ? readJpeg(new Uint8Array(await file.arrayBuffer()))
    : null;
}
