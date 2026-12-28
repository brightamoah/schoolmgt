/** Unpacks a WOFF file into the plain font file (TTF) that a PDF needs. WOFF only compresses each table. */
export async function woffToTtf(woff: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const source = new DataView(woff);
  if (source.getUint32(0) !== 0x774F4646) throw new Error("Not a WOFF font.");
  const count = source.getUint16(12);

  const tables = await Promise.all(Array.from({ length: count }, async (_, index) => {
    const entry = 44 + index * 20;
    const offset = source.getUint32(entry + 4);
    const packed = source.getUint32(entry + 8);
    const length = source.getUint32(entry + 12);
    const data = new Uint8Array(woff, offset, packed);
    return {
      tag: source.getUint32(entry),
      checksum: source.getUint32(entry + 16),
      length,
      data: packed < length
        ? await inflate(data)
        : data,
    };
  }));

  const padded = (length: number) => (length + 3) & ~3;
  const start = 12 + count * 16;
  const result = new Uint8Array(start + tables.reduce((sum, table) => sum + padded(table.length), 0));
  const target = new DataView(result.buffer);
  const power = 2 ** Math.floor(Math.log2(count));
  target.setUint32(0, source.getUint32(4));
  target.setUint16(4, count);
  target.setUint16(6, power * 16);
  target.setUint16(8, Math.log2(power));
  target.setUint16(10, (count - power) * 16);

  let offset = start;
  tables.forEach((table, index) => {
    const entry = 12 + index * 16;
    target.setUint32(entry, table.tag);
    target.setUint32(entry + 4, table.checksum);
    target.setUint32(entry + 8, offset);
    target.setUint32(entry + 12, table.length);
    result.set(table.data, offset);
    offset += padded(table.length);
  });
  return result;
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The font files hold different letters: `latin` the usual ones, `ext` letters such as ɛ, ɔ and ₵. */
export type GlyphSet = "latin" | "ext" | "other";

const LATIN = /[\u0020-\u00FF\u0131\u0152\u0153\u02BB\u02BC\u02C6\u02DA\u02DC\u2000-\u206F\u20AC\u2122\u2191\u2193\u2212\u2215]/;
const EXTENDED = /[\u0100-\u02BA\u1D00-\u1DBF\u1E00-\u1E9F\u1EF2-\u1EFF\u20A0-\u20C0\u2113\u2C60-\u2C7F\uA720-\uA7FF]/;

export function glyphSetOf(character: string): GlyphSet {
  if (LATIN.test(character)) return "latin";
  return EXTENDED.test(character)
    ? "ext"
    : "other";
}

export type TextPart = { start: number; end: number; set: GlyphSet };

/** Words, split again where the font file changes. Spaces are left out. */
export function splitText(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let index = 0;
  for (const character of text) {
    const end = index + character.length;
    if (!/\s/.test(character)) {
      const set = glyphSetOf(character);
      const last = parts.at(-1);
      if (last && last.end === index && last.set === set) last.end = end;
      else parts.push({ start: index, end, set });
    }
    index = end;
  }
  return parts;
}
