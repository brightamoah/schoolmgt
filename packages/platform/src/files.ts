/** Helpers for images kept in the private bucket. The database stores `r2://files/<key>` references. */
export type StoredImageType = "image/png" | "image/jpeg" | "image/webp";

const REF_PREFIX = "r2://files/";
const EXTENSIONS: Record<StoredImageType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

/** The real image type from the file's first bytes; the type the browser claims is not trusted. */
export function detectImageType(bytes: Uint8Array): StoredImageType | null {
  if (startsWith(bytes, [
    0x89,
    0x50,
    0x4E,
    0x47,
    0x0D,
    0x0A,
    0x1A,
    0x0A,
  ])) {
    return "image/png";
  }
  if (startsWith(bytes, [0xFF, 0xD8, 0xFF])) return "image/jpeg";
  const riff = startsWith(bytes, [0x52, 0x49, 0x46, 0x46]);
  if (riff && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Every upload gets a new name, so an old link or cached copy never shows a different image. */
export function newImageRef(tenantId: string, folder: string, type: StoredImageType): string {
  return `${REF_PREFIX}tenants/${tenantId}/${folder}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
}

/** The object key, only when the reference belongs to this tenant. */
export function fileObjectKey(ref: string | null, tenantId: string): string | null {
  return ref?.startsWith(`${REF_PREFIX}tenants/${tenantId}/`)
    ? ref.slice(REF_PREFIX.length)
    : null;
}
