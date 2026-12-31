import type { Jpeg } from "./jpeg";

/** What the invoice and the receipt share. */
export const INK = "#18181b";
export const BODY = "#3f3f46";
export const MUTED = "#71717b";
export const LINE = "#e4e4e7";

/** Whether dark text reads better than white on this colour. */
export function isLight(hex: string): boolean {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.25;
}

export function fit(picture: Jpeg, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / picture.width, maxHeight / picture.height);
  return { width: picture.width * scale, height: picture.height * scale };
}
