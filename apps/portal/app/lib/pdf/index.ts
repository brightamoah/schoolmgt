import type { Mark, Weight } from "./collect";
import type { GlyphSet } from "./font";
import type { DocumentPaperSize } from "~/utils/invoiceDesign";
import latin400 from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import latin500 from "@fontsource/inter/files/inter-latin-500-normal.woff?url";
import latin600 from "@fontsource/inter/files/inter-latin-600-normal.woff?url";
import latin700 from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import ext400 from "@fontsource/inter/files/inter-latin-ext-400-normal.woff?url";
import ext500 from "@fontsource/inter/files/inter-latin-ext-500-normal.woff?url";
import ext600 from "@fontsource/inter/files/inter-latin-ext-600-normal.woff?url";
import ext700 from "@fontsource/inter/files/inter-latin-ext-700-normal.woff?url";
import { jsPDF as PdfDocument } from "jspdf";
import { BASELINE, collectMarks } from "./collect";
import { woffToTtf } from "./font";
import { pageStarts } from "./pages";
import { openStage } from "./stage";

/**
 * Writes documents to a PDF file from the page itself: the same design as on screen, with real text that
 * can be selected and searched. Nothing goes to a server. Load it with `import()`; `<AppPdfActions>` does.
 */
export type PdfOptions = {
  title: string;
  paper?: DocumentPaperSize;
  landscape?: boolean;
  /** Millimetres around the page. */
  margin?: number;
  /** Lays the document out this wide, in pixels, and scales it to the paper. */
  layoutWidth?: number;
  /** Shrinks a document that is too tall instead of using a second page. */
  onePage?: boolean;
  /** Stretches a short document to the whole page, so its footer sits at the bottom. */
  fillPage?: boolean;
  onProgress?: (done: number, total: number) => void;
};

const FONTS: Record<Exclude<GlyphSet, "other">, Record<Weight, string>> = {
  latin: {
    400: latin400,
    500: latin500,
    600: latin600,
    700: latin700,
  },
  ext: {
    400: ext400,
    500: ext500,
    600: ext600,
    700: ext700,
  },
};
const files = new Map<string, Promise<string>>();

function fontFile(url: string): Promise<string> {
  let file = files.get(url);
  if (!file) {
    file = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`The font could not be loaded (${response.status}).`);
        return response.arrayBuffer();
      })
      .then(woffToTtf)
      .then((bytes) => {
        let binary = "";
        for (let index = 0; index < bytes.length; index += 8192) {
          binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
        }
        return btoa(binary);
      });
    file.catch(() => files.delete(url));
    files.set(url, file);
  }
  return file;
}

const POINTS_PER_PIXEL = 0.75;
const POINTS_PER_MM = 72 / 25.4;
const THERMAL_WIDTH_PT = 80 * POINTS_PER_MM;

export async function createPdf(sources: HTMLElement[], options: PdfOptions): Promise<Blob> {
  const { title, paper = "a4", landscape = false, margin = 12, layoutWidth, onePage, fillPage, onProgress } = options;
  const thermal = paper === "thermal_80";
  const edge = margin * POINTS_PER_MM;
  const loaded = new Set<string>();
  let doc: PdfDocument | null = null;

  async function useFonts(target: PdfDocument, marks: Mark[]) {
    for (const mark of marks) {
      if (mark.type !== "text") continue;
      const name = `Inter-${mark.set}-${mark.weight}`;
      if (loaded.has(name)) continue;
      loaded.add(name);
      target.addFileToVFS(`${name}.ttf`, await fontFile(FONTS[mark.set][mark.weight]));
      target.addFont(`${name}.ttf`, name, "normal");
    }
  }

  function draw(
    target: PdfDocument,
    marks: Mark[],
    start: number,
    end: number,
    scale: number,
    left: number,
    contentWidth: number,
  ) {
    const x = (value: number) => left + value * scale;
    const y = (value: number) => edge + (value - start) * scale;
    function shape(mark: { x: number; y: number; width: number; height: number; radius: number }, style: "F" | "S" | null) {
      const radius = mark.radius * scale;
      // jsPDF accepts null (only the outline, for clipping), but its types do not say so.
      if (radius > 0) target.roundedRect(x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, radius, radius, style as "S");
      else target.rect(x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, style as "S");
    }
    function clip(mark: Parameters<typeof shape>[0]) {
      target.saveGraphicsState();
      shape(mark, null);
      target.clip();
      target.discardPath();
    }

    // Nothing may run into the margin where a tall box continues on the next page.
    clip({
      x: -edge / scale,
      y: start - 1,
      width: (contentWidth + edge * 2) / scale,
      height: end - start + 2,
      radius: 0,
    });
    for (const mark of marks) {
      if (mark.type === "clip") {
        clip(mark);
        continue;
      }
      if (mark.type === "unclip") {
        target.restoreGraphicsState();
        continue;
      }
      if (mark.y >= end - 0.5 || mark.y + mark.height <= start + 0.5) continue;
      if (mark.type === "fill") {
        target.setFillColor(...mark.color);
        shape(mark, "F");
      }
      else if (mark.type === "outline") {
        target.setDrawColor(...mark.color);
        target.setLineWidth(mark.line * scale);
        shape(mark, "S");
      }
      else if (mark.type === "image") {
        target.addImage(mark.data, mark.format, x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, mark.key, "FAST");
      }
      else {
        target.setFont(`Inter-${mark.set}-${mark.weight}`, "normal");
        target.setFontSize(mark.size * scale);
        target.setTextColor(...mark.color);
        // The same width as on screen, whatever the browser did with kerning and figures.
        const length = [...mark.text].length;
        const space = length > 1
          ? (mark.width * scale - target.getTextWidth(mark.text)) / (length - 1)
          : 0;
        target.text(mark.text, x(mark.x), y(mark.y + mark.height * BASELINE), { charSpace: space, baseline: "alphabetic" });
      }
    }
    target.restoreGraphicsState();
  }

  function createDoc(format: string | [number, number]): PdfDocument {
    const created = new PdfDocument({
      unit: "pt",
      format,
      orientation: landscape && !thermal
        ? "landscape"
        : "portrait",
      compress: true,
    });
    created.setProperties({ title, creator: "Athena" });
    return created;
  }

  if (!thermal) doc = createDoc(paper);

  const stage = await openStage();
  try {
    for (const [index, source] of sources.entries()) {
      const contentWidth = thermal
        ? THERMAL_WIDTH_PT - edge * 2
        : doc!.internal.pageSize.getWidth() - edge * 2;
      const pixelsWide = layoutWidth ?? contentWidth / POINTS_PER_PIXEL;
      const fullScale = contentWidth / pixelsWide;
      const fixedHeight = !thermal && fillPage
        ? (doc!.internal.pageSize.getHeight() - edge * 2) / fullScale - 1
        : undefined;

      const placed = await stage.place(source, pixelsWide, fixedHeight);
      const { marks, blocks, width, height } = await collectMarks(placed);

      if (thermal) {
        const slipHeight = Math.max(80 * POINTS_PER_MM, height * fullScale + edge * 2);
        const format: [number, number] = [THERMAL_WIDTH_PT, slipHeight];
        if (!doc) doc = createDoc(format);
        else doc.addPage(format, "portrait");
        await useFonts(doc, marks);
        draw(doc, marks, 0, height + 1, fullScale, edge, contentWidth);
      }
      else {
        const target = doc!;
        const contentHeight = target.internal.pageSize.getHeight() - edge * 2;
        await useFonts(target, marks);
        const scale = onePage
          ? Math.min(fullScale, contentHeight / height)
          : fullScale;
        const pageHeight = contentHeight / scale;
        const starts = pageStarts(blocks, height, pageHeight);
        const left = edge + Math.max(0, contentWidth - width * scale) / 2 * (onePage
          ? 1
          : 0);
        starts.forEach((start, page) => {
          if (index > 0 || page > 0) {
            target.addPage(paper, landscape
              ? "landscape"
              : "portrait");
          }
          draw(target, marks, start, starts[page + 1] ?? start + pageHeight, scale, left, contentWidth);
        });
      }
      onProgress?.(index + 1, sources.length);
      // Lets the page show the progress between documents.
      await new Promise(resolve => setTimeout(resolve));
    }
  }
  finally {
    stage.close();
  }
  return (doc ?? createDoc("a4")).output("blob");
}
