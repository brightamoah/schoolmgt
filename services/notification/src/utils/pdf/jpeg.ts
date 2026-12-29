export type Jpeg = { bytes: Uint8Array; width: number; height: number };

/** Reads the size of a colour JPEG. Null for anything else, whatever it claims to be. */
export function readJpeg(bytes: Uint8Array): Jpeg | null {
  if (bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 10 <= bytes.length) {
    if (bytes[offset] !== 0xFF) return null;
    const marker = bytes[offset + 1]!;
    const length = view.getUint16(offset + 2);
    // Start of frame: baseline, extended or progressive.
    if (marker >= 0xC0 && marker <= 0xC2) {
      const height = view.getUint16(offset + 5);
      const width = view.getUint16(offset + 7);
      return bytes[offset + 4] === 8 && bytes[offset + 9] === 3 && width > 0 && height > 0
        ? { bytes, width, height }
        : null;
    }
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}
