import { Buffer } from "node:buffer";
import source from "../../assets/pdfFonts.json";

export type FontName = keyof typeof source;
export type Glyph = { id: number; width: number };
export type PdfFont = {
  name: FontName;
  ascent: number;
  descent: number;
  box: number[];
  glyphs: Map<number, Glyph>;
  /** The compressed font file, copied into the PDF as it is. */
  file: Buffer;
  length: number;
};

const loaded = new Map<FontName, PdfFont>();

/** Unpacked on first use and kept, because every PDF needs the same few fonts. */
export function pdfFont(name: FontName): PdfFont {
  let font = loaded.get(name);
  if (!font) {
    const { glyphs, file, ...rest } = source[name];
    const numbers = glyphs.split(" ").map(Number);
    const map = new Map<number, Glyph>();
    for (let index = 0; index < numbers.length; index += 3) {
      map.set(numbers[index]!, { id: numbers[index + 1]!, width: numbers[index + 2]! });
    }
    font = {
      ...rest,
      name,
      glyphs: map,
      file: Buffer.from(file, "base64"),
    };
    loaded.set(name, font);
  }
  return font;
}
