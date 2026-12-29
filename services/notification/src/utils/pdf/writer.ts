import type { FontName, Glyph } from "./fonts";
import type { Jpeg } from "./jpeg";
import { Buffer } from "node:buffer";
import { pdfFont } from "./fonts";

/**
 * A small PDF writer. The usual libraries take apart a whole font for each document, which is too much work for
 * the processor time a Worker gets; here the prepared font files are only copied.
 *
 * Positions are in points from the top left corner of the page, and text is placed by its baseline.
 */
export type TextStyle = { size: number; color: string; bold?: boolean };
type Run = { font: FontName; glyphs: Glyph[] };

const number = (value: number) => String(Math.round(value * 100) / 100);

function color(hex: string): string {
  return [1, 3, 5].map(at => number(Number.parseInt(hex.slice(at, at + 2), 16) / 255)).join(" ");
}

/** Text in a PDF's own details (title), which has its own encoding. */
function textString(text: string): string {
  return `<FEFF${Buffer.from(text, "utf16le").swap16().toString("hex")}>`;
}

/** Splits text where the font file changes. A letter no font has becomes a question mark. */
function toRuns(text: string, bold: boolean): Run[] {
  const weight = bold
    ? 600
    : 400;
  const names: FontName[] = [`latin-${weight}`, `latin-ext-${weight}`];
  const runs: Run[] = [];
  for (const character of text.normalize("NFC")) {
    const code = character.codePointAt(0)!;
    const name = names.find(item => pdfFont(item).glyphs.has(code));
    const font = name ?? names[0]!;
    const glyph = pdfFont(font).glyphs.get(name
      ? code
      : 63)!;
    const last = runs.at(-1);
    if (last?.font === font) {
      last.glyphs.push(glyph);
    }
    else {
      runs.push({
        font,
        glyphs: [glyph],
      });
    }
  }
  return runs;
}

const runWidth = (run: Run) => run.glyphs.reduce((sum, glyph) => sum + glyph.width, 0);

export class PdfWriter {
  private readonly pages: string[][] = [];
  private readonly used = new Map<FontName, Map<number, number>>();

  constructor(
    readonly width: number,
    readonly height: number,
    private readonly title: string,
    private readonly picture: Jpeg | null,
  ) {
    this.addPage();
  }

  addPage(): void {
    this.pages.push([]);
  }

  private draw(...operations: string[]): void {
    this.pages.at(-1)!.push(...operations);
  }

  measure(text: string, { size, bold = false }: Pick<TextStyle, "size" | "bold">): number {
    return toRuns(text, bold).reduce((sum, run) => sum + runWidth(run), 0) * size / 1000;
  }

  /** `x` is the left edge, the middle or the right edge, by `align`. */
  text(text: string, x: number, baseline: number, style: TextStyle, align: "left" | "center" | "right" = "left"): void {
    const runs = toRuns(text, style.bold ?? false);
    const width = runs.reduce((sum, run) => sum + runWidth(run), 0) * style.size / 1000;
    let left = x - (align === "right"
      ? width
      : align === "center"
        ? width / 2
        : 0);
    this.draw(`${color(style.color)} rg`);
    for (const run of runs) {
      let letters = this.used.get(run.font);
      if (!letters) this.used.set(run.font, letters = new Map());
      for (const glyph of run.glyphs) letters.set(glyph.id, glyph.width);
      const codes = run.glyphs.map(glyph => glyph.id.toString(16).padStart(4, "0")).join("");
      this.draw(`BT /${run.font} ${number(style.size)} Tf ${number(left)} ${number(this.height - baseline)} Td <${codes}> Tj ET`);
      left += runWidth(run) * style.size / 1000;
    }
  }

  /** Lines that fit in `width`. A word longer than a line is cut. */
  wrap(text: string, width: number, style: Pick<TextStyle, "size" | "bold">): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split("\n")) {
      let line = "";
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const longer = line
          ? `${line} ${word}`
          : word;
        if (this.measure(longer, style) <= width) {
          line = longer;
          continue;
        }
        if (line) lines.push(line);
        line = "";
        for (const letter of word) {
          if (line && this.measure(line + letter, style) > width) {
            lines.push(line);
            line = "";
          }
          line += letter;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  box(x: number, y: number, width: number, height: number, fill: string): void {
    this.draw(`${color(fill)} rg ${number(x)} ${number(this.height - y - height)} ${number(width)} ${number(height)} re f`);
  }

  image(x: number, y: number, width: number, height: number): void {
    if (!this.picture) return;
    this.draw(`q ${number(width)} 0 0 ${number(height)} ${number(x)} ${number(this.height - y - height)} cm /Logo Do Q`);
  }

  finish(): Buffer {
    const parts: Buffer[] = [];
    const offsets: number[] = [];
    let size = 0;
    const write = (part: Buffer | string) => {
      const bytes = typeof part === "string"
        ? Buffer.from(part, "latin1")
        : part;
      parts.push(bytes);
      size += bytes.length;
    };
    let lastId = 0;
    const reserve = () => ++lastId;
    const object = (id: number, body: string, stream?: Uint8Array) => {
      offsets[id] = size;
      if (!stream) return write(`${id} 0 obj\n${body}\nendobj\n`);
      write(`${id} 0 obj\n<<${body} /Length ${stream.length}>>\nstream\n`);
      write(Buffer.from(stream.buffer, stream.byteOffset, stream.byteLength));
      write("\nendstream\nendobj\n");
    };

    write("%PDF-1.7\n%\u00E2\u00E3\u00CF\u00D3\n");
    const catalog = reserve();
    const tree = reserve();
    const info = reserve();

    const fonts = [...this.used].map(([name, letters]) => {
      const font = pdfFont(name);
      const [id, child, descriptor, file, unicode] = [
        reserve(),
        reserve(),
        reserve(),
        reserve(),
        reserve(),
      ] as const;
      const ids = [...letters].sort(([a], [b]) => a - b);
      const characters = new Map([...font.glyphs].map(([code, glyph]) => [glyph.id, code]));
      const base = `ATHENA+Inter-${name}`;
      object(id, `<</Type /Font /Subtype /Type0 /BaseFont /${base} /Encoding /Identity-H /DescendantFonts [${child} 0 R] /ToUnicode ${unicode} 0 R>>`);
      object(child, `<</Type /Font /Subtype /CIDFontType2 /BaseFont /${base} /CIDSystemInfo <</Registry (Adobe) /Ordering (Identity) /Supplement 0>> /FontDescriptor ${descriptor} 0 R /CIDToGIDMap /Identity /DW 0 /W [${ids.map(([glyph, width]) => `${glyph} [${width}]`).join(" ")}]>>`);
      object(descriptor, `<</Type /FontDescriptor /FontName /${base} /Flags 4 /FontBBox [${font.box.join(" ")}] /ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight 727 /StemV 80 /FontFile2 ${file} 0 R>>`);
      object(file, `/Filter /FlateDecode /Length1 ${font.length}`, font.file);
      // Lets people select, search and copy the text.
      const hex = (value: number) => value.toString(16).padStart(4, "0");
      const pairs = ids.map(([glyph]) => `<${hex(glyph)}> <${hex(characters.get(glyph) ?? 63)}>`);
      const blocks: string[] = [];
      for (let start = 0; start < pairs.length; start += 100) {
        const block = pairs.slice(start, start + 100);
        blocks.push(`${block.length} beginbfchar\n${block.join("\n")}\nendbfchar`);
      }
      object(unicode, "", Buffer.from(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Letters def /CMapType 2 def 1 begincodespacerange <0000> <ffff> endcodespacerange\n${blocks.join("\n")}\nendcmap end end`, "latin1"));
      return `/${name} ${id} 0 R`;
    });

    let picture = "";
    if (this.picture) {
      const id = reserve();
      object(id, `/Type /XObject /Subtype /Image /Width ${this.picture.width} /Height ${this.picture.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, this.picture.bytes);
      picture = ` /XObject <</Logo ${id} 0 R>>`;
    }

    const resources = `<</Font <<${fonts.join(" ")}>>${picture}>>`;
    const pages = this.pages.map((operations) => {
      const [id, content] = [
        reserve(),
        reserve(),
      ] as const;
      object(id, `<</Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${number(this.width)} ${number(this.height)}] /Resources ${resources} /Contents ${content} 0 R>>`);
      object(content, "", Buffer.from(operations.join("\n"), "latin1"));
      return `${id} 0 R`;
    });
    object(tree, `<</Type /Pages /Kids [${pages.join(" ")}] /Count ${pages.length}>>`);
    object(catalog, `<</Type /Catalog /Pages ${tree} 0 R /Lang (en) /ViewerPreferences <</DisplayDocTitle true>>>>`);
    object(info, `<</Title ${textString(this.title)} /Producer (Athena)>>`);

    const start = size;
    write(`xref\n0 ${lastId + 1}\n0000000000 65535 f \n`);
    for (let id = 1; id <= lastId; id++) write(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
    write(`trailer\n<</Size ${lastId + 1} /Root ${catalog} 0 R /Info ${info} 0 R>>\nstartxref\n${start}\n%%EOF\n`);
    return Buffer.concat(parts);
  }
}
