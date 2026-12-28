import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { glyphSetOf, splitText, woffToTtf } from "../app/lib/pdf/font";
import { pageStarts } from "../app/lib/pdf/pages";

const line = (top: number, height = 20) => ({ top, bottom: top + height });

describe("page breaks", () => {
  it("keeps a document that fits on one page", () => {
    expect(pageStarts([
      line(0),
      line(980),
    ], 1000.3, 1000)).toEqual([0]);
  });

  it("moves a row that would be cut to the next page", () => {
    expect(pageStarts([
      line(970),
      line(990),
      line(1010),
    ], 1500, 1000)).toEqual([0, 990]);
  });

  it("moves a whole block when a row inside it would be cut", () => {
    expect(pageStarts([
      line(990),
      { top: 900, bottom: 1100 },
    ], 1500, 1000)).toEqual([0, 900]);
  });

  it("cuts a block taller than a page, and always ends", () => {
    expect(pageStarts([
      { top: 0, bottom: 2500 },
    ], 2500, 1000)).toEqual([0, 1000, 2000]);
  });
});

describe("text", () => {
  it("knows which font file holds a letter", () => {
    expect([..."aé−"].map(glyphSetOf)).toEqual(["latin", "latin", "latin"]);
    expect([..."ɛɔŋ₵"].map(glyphSetOf)).toEqual(["ext", "ext", "ext", "ext"]);
    expect(glyphSetOf("中")).toBe("other");
  });

  it("splits words where the font file changes", () => {
    const text = "Akɔsua Ɔsei";
    expect(splitText(text).map(part => text.slice(part.start, part.end))).toEqual(["Ak", "ɔ", "sua", "Ɔ", "sei"]);
  });
});

it("unpacks the fonts it puts in a PDF", async () => {
  const path = createRequire(import.meta.url).resolve("@fontsource/inter/files/inter-latin-400-normal.woff");
  const font = await woffToTtf(new Uint8Array(readFileSync(path)).buffer);
  const view = new DataView(font.buffer);
  const names = Array.from({
    length: view.getUint16(4),
  }, (_, index) =>
    String.fromCharCode(...font.subarray(12 + index * 16, 16 + index * 16)));
  expect(view.getUint32(0)).toBe(0x00010000);
  expect(names).toEqual(expect.arrayContaining([
    "cmap",
    "glyf",
    "head",
    "hhea",
    "hmtx",
    "loca",
    "maxp",
  ]));
});
