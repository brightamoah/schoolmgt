import type { PaperSize } from "@athena/contracts";
import type { Mark, Weight } from "./collect";
import type { GlyphSet } from "./font";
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
  paper?: PaperSize;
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

export async function createPdf(sources: HTMLElement[], options: PdfOptions): Promise<Blob> {
  const { title, paper = "a4", landscape = false, margin = 12, layoutWidth, onePage, fillPage, onProgress } = options;
  const doc = new PdfDocument({
    unit: "pt",
    format: paper,
    orientation: landscape
      ? "landscape"
      : "portrait",
    compress: true,
  });
  doc.setProperties({ title, creator: "Athena" });
  const edge = margin * POINTS_PER_MM;
  const contentWidth = doc.internal.pageSize.getWidth() - edge * 2;
  const contentHeight = doc.internal.pageSize.getHeight() - edge * 2;
  const pixelsWide = layoutWidth ?? contentWidth / POINTS_PER_PIXEL;
  const fullScale = contentWidth / pixelsWide;

  const loaded = new Set<string>();
  async function useFonts(marks: Mark[]) {
    for (const mark of marks) {
      if (mark.type !== "text") continue;
      const name = `Inter-${mark.set}-${mark.weight}`;
      if (loaded.has(name)) continue;
      loaded.add(name);
      doc.addFileToVFS(`${name}.ttf`, await fontFile(FONTS[mark.set][mark.weight]));
      doc.addFont(`${name}.ttf`, name, "normal");
    }
  }

  function draw(marks: Mark[], start: number, end: number, scale: number, left: number) {
    const x = (value: number) => left + value * scale;
    const y = (value: number) => edge + (value - start) * scale;
    function shape(mark: { x: number; y: number; width: number; height: number; radius: number }, style: "F" | "S" | null) {
      const radius = mark.radius * scale;
      // jsPDF accepts null (only the outline, for clipping), but its types do not say so.
      if (radius > 0) doc.roundedRect(x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, radius, radius, style as "S");
      else doc.rect(x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, style as "S");
    }
    function clip(mark: Parameters<typeof shape>[0]) {
      doc.saveGraphicsState();
      shape(mark, null);
      doc.clip();
      doc.discardPath();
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
        doc.restoreGraphicsState();
        continue;
      }
      if (mark.y >= end - 0.5 || mark.y + mark.height <= start + 0.5) continue;
      if (mark.type === "fill") {
        doc.setFillColor(...mark.color);
        shape(mark, "F");
      }
      else if (mark.type === "outline") {
        doc.setDrawColor(...mark.color);
        doc.setLineWidth(mark.line * scale);
        shape(mark, "S");
      }
      else if (mark.type === "image") {
        doc.addImage(mark.data, mark.format, x(mark.x), y(mark.y), mark.width * scale, mark.height * scale, mark.key, "FAST");
      }
      else {
        doc.setFont(`Inter-${mark.set}-${mark.weight}`, "normal");
        doc.setFontSize(mark.size * scale);
        doc.setTextColor(...mark.color);
        // The same width as on screen, whatever the browser did with kerning and figures.
        const length = [...mark.text].length;
        const space = length > 1
          ? (mark.width * scale - doc.getTextWidth(mark.text)) / (length - 1)
          : 0;
        doc.text(mark.text, x(mark.x), y(mark.y + mark.height * BASELINE), { charSpace: space, baseline: "alphabetic" });
      }
    }
    doc.restoreGraphicsState();
  }

  const stage = await openStage();
  try {
    for (const [index, source] of sources.entries()) {
      const placed = await stage.place(source, pixelsWide, fillPage
        ? contentHeight / fullScale - 1
        : undefined);
      const { marks, blocks, width, height } = await collectMarks(placed);
      await useFonts(marks);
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
          doc.addPage(paper, landscape
            ? "landscape"
            : "portrait");
        }
        draw(marks, start, starts[page + 1] ?? start + pageHeight, scale, left);
      });
      onProgress?.(index + 1, sources.length);
      // Lets the page show the progress between documents.
      await new Promise(resolve => setTimeout(resolve));
    }
  }
  finally {
    stage.close();
  }
  return doc.output("blob");
}
