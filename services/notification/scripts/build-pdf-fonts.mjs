// Writes src/assets/pdfFonts.json: Inter, reduced to what a PDF needs and already compressed, so drawing a
// PDF while an email is sent costs almost no processor time. Run it again only when Inter is updated:
//   node services/notification/scripts/build-pdf-fonts.mjs
import { Buffer } from "node:buffer";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

// The portal owns the font package; its own PDFs use the same files.
const require = createRequire(new URL("../../../apps/portal/package.json", import.meta.url));
const KEPT = [
  "cvt ",
  "fpgm",
  "glyf",
  "head",
  "hhea",
  "hmtx",
  "loca",
  "maxp",
  "prep",
];

function readTables(woff) {
  const tables = new Map();
  for (let index = 0; index < woff.readUInt16BE(12); index++) {
    const entry = 44 + index * 20;
    const offset = woff.readUInt32BE(entry + 4);
    const packed = woff.readUInt32BE(entry + 8);
    const length = woff.readUInt32BE(entry + 12);
    const data = woff.subarray(offset, offset + packed);
    tables.set(woff.toString("latin1", entry, entry + 4), {
      checksum: woff.readUInt32BE(entry + 16),
      data: packed < length
        ? inflateSync(data)
        : data,
    });
  }
  return tables;
}

function writeTtf(tables) {
  const names = KEPT.filter(name => tables.has(name));
  const power = 2 ** Math.floor(Math.log2(names.length));
  const header = Buffer.alloc(12 + names.length * 16);
  header.writeUInt32BE(0x00010000, 0);
  header.writeUInt16BE(names.length, 4);
  header.writeUInt16BE(power * 16, 6);
  header.writeUInt16BE(Math.log2(power), 8);
  header.writeUInt16BE((names.length - power) * 16, 10);
  const parts = [header];
  let offset = header.length;
  names.forEach((name, index) => {
    const { checksum, data } = tables.get(name);
    const entry = 12 + index * 16;
    header.write(name, entry, "latin1");
    header.writeUInt32BE(checksum, entry + 4);
    header.writeUInt32BE(offset, entry + 8);
    header.writeUInt32BE(data.length, entry + 12);
    const padded = Buffer.alloc((data.length + 3) & ~3);
    data.copy(padded);
    parts.push(padded);
    offset += padded.length;
  });
  return Buffer.concat(parts);
}

/** Letter to glyph, from the format 4 table every font here has. */
function readCharacters(cmap) {
  const characters = new Map();
  for (let index = 0; index < cmap.readUInt16BE(2); index++) {
    const start = cmap.readUInt32BE(4 + index * 8 + 4);
    if (cmap.readUInt16BE(start) !== 4) continue;
    const segments = cmap.readUInt16BE(start + 6) / 2;
    for (let segment = 0; segment < segments; segment++) {
      const at = part => start + 14 + part * segments * 2 + segment * 2;
      const end = cmap.readUInt16BE(at(0));
      const first = cmap.readUInt16BE(at(1) + 2);
      const delta = cmap.readUInt16BE(at(2) + 2);
      const rangeAt = at(3) + 2;
      const range = cmap.readUInt16BE(rangeAt);
      for (let code = first; code <= end && code !== 0xFFFF; code++) {
        let glyph = code;
        if (range !== 0) {
          glyph = cmap.readUInt16BE(rangeAt + range + (code - first) * 2);
          if (glyph === 0) continue;
        }
        characters.set(code, (glyph + delta) & 0xFFFF);
      }
    }
  }
  return characters;
}

const fonts = {};
for (const weight of [400, 600]) {
  for (const set of ["latin", "latin-ext"]) {
    const tables = readTables(readFileSync(require.resolve(`@fontsource/inter/files/inter-${set}-${weight}-normal.woff`)));
    const head = tables.get("head").data;
    const hhea = tables.get("hhea").data;
    const hmtx = tables.get("hmtx").data;
    const scale = 1000 / head.readUInt16BE(18);
    const measured = hhea.readUInt16BE(34);
    const ttf = writeTtf(tables);
    const characters = [
      ...readCharacters(tables.get("cmap").data),
    ].sort(([a], [b]) => a - b);
    fonts[`${set}-${weight}`] = {
      ascent: Math.round(hhea.readInt16BE(4) * scale),
      descent: Math.round(hhea.readInt16BE(6) * scale),
      box: [36, 38, 40, 42].map(at => Math.round(head.readInt16BE(at) * scale)),
      // Letter, glyph and width in thousandths of the font size, one after the other.
      glyphs: characters.flatMap(([code, glyph]) => [
        code,
        glyph,
        Math.round(hmtx.readUInt16BE(Math.min(glyph, measured - 1) * 4) * scale),
      ]).join(" "),
      length: ttf.length,
      file: deflateSync(ttf, { level: 9 }).toString("base64"),
    };
  }
}

const target = fileURLToPath(new URL("../src/assets/pdfFonts.json", import.meta.url));
mkdirSync(fileURLToPath(new URL("../src/assets/", import.meta.url)), { recursive: true });
writeFileSync(target, `${JSON.stringify(fonts, null, 2)}\n`);
for (const [name, font] of Object.entries(fonts)) {
  console.info(`${name}: ${font.glyphs.split(" ").length / 3} letters, ${Math.round(font.file.length * 0.75 / 1024)} KB`);
}
