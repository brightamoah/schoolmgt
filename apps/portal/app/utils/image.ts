/**
 * Shrinks an image and redraws it as WebP, which also drops hidden data such as where a photo was
 * taken. `square` keeps the middle of the picture. Throws `too_large` when it cannot get small enough.
 */
export async function prepareImage(
  file: File,
  { maxSize, maxBytes, square = false }: { maxSize: number; maxBytes: number; square?: boolean },
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const width = square
    ? side
    : bitmap.width;
  const height = square
    ? side
    : bitmap.height;
  const scale = Math.min(1, maxSize / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(
    bitmap,
    (bitmap.width - width) / 2,
    (bitmap.height - height) / 2,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  bitmap.close();

  for (const quality of [0.92, 0.8, 0.6]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
    if (!blob) throw new Error("encode_failed");
    if (blob.size <= maxBytes) return blob;
  }
  throw new Error("too_large");
}
