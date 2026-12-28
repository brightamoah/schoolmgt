import type { GlyphSet } from "./font";
import type { Block } from "./pages";
import { splitText } from "./font";

export type Rgb = [number, number, number];
type Box = { x: number; y: number; width: number; height: number };
export type Weight = 400 | 500 | 600 | 700;

/** What to draw, in order, in pixels from the top left corner of the document. */
export type Mark = Box & (
  | { type: "fill"; color: Rgb; radius: number }
  | { type: "outline"; color: Rgb; radius: number; line: number }
  | { type: "text"; text: string; color: Rgb; size: number; weight: Weight; set: Exclude<GlyphSet, "other"> }
  | { type: "image"; data: string; format: "PNG" | "JPEG"; key: string }
  | { type: "clip"; radius: number }
  | { type: "unclip" }
);

/** Pictures are kept at three times the size on screen, about 290 dots per inch. */
const DENSITY = 3;
/** Where Inter's baseline is, from the top of a line's box. */
const BASELINE = 0.96875 / 1.2102;
export { BASELINE };

function canvasOf(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas.getContext("2d", { willReadFrequently: true })!;
}

/** Any CSS colour, seen through onto what is behind it. */
function colorMixer() {
  const context = canvasOf(1, 1);
  const known = new Map<string, Rgb | null>();
  return (color: string, behind: Rgb): Rgb | null => {
    if (color === "transparent" || color === "rgba(0, 0, 0, 0)") return null;
    const key = `${color}|${behind.join()}`;
    if (!known.has(key)) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
      const share = alpha / 255;
      known.set(key, alpha === 0
        ? null
        : [red, green, blue].map((value, index) => Math.round(value * share + behind[index]! * (1 - share))) as Rgb);
    }
    return known.get(key)!;
  };
}

function loadImage(source: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = source;
  return image.decode().then(() => image, () => null);
}

function nearestWeight(value: string): Weight {
  const weight = Math.round((Number(value) || 400) / 100) * 100;
  return Math.min(700, Math.max(400, weight)) as Weight;
}

/** Reads a laid out document: its boxes, lines, words and pictures, and what a page may not cut through. */
export async function collectMarks(root: HTMLElement): Promise<{ marks: Mark[]; blocks: Block[]; width: number; height: number }> {
  const view = root.ownerDocument.defaultView!;
  const origin = root.getBoundingClientRect();
  const marks: Mark[] = [];
  const blocks: Block[] = [];
  const mix = colorMixer();
  const at = (rect: DOMRect): Box => ({
    x: rect.left - origin.left,
    y: rect.top - origin.top,
    width: rect.width,
    height: rect.height,
  });
  const keep = (box: Box) => blocks.push({ top: box.y, bottom: box.y + box.height });

  function addPicture(context: CanvasRenderingContext2D, box: Box, key: string, photo = false) {
    marks.push({
      type: "image",
      ...box,
      key,
      format: photo
        ? "JPEG"
        : "PNG",
      data: photo
        ? context.canvas.toDataURL("image/jpeg", 0.9)
        : context.canvas.toDataURL("image/png"),
    });
    keep(box);
  }

  function addImage(image: HTMLImageElement, style: CSSStyleDeclaration, box: Box) {
    if (!image.naturalWidth || !box.width || !box.height) return;
    const cover = style.objectFit === "cover";
    const fit = style.objectFit === "contain" || style.objectFit === "scale-down" || cover;
    const ratios = [box.width / image.naturalWidth, box.height / image.naturalHeight] as const;
    const scale = cover
      ? Math.max(...ratios)
      : Math.min(...ratios);
    const width = fit
      ? image.naturalWidth * scale
      : box.width;
    const height = fit
      ? image.naturalHeight * scale
      : box.height;
    const photo = image.src.includes("/photo?");
    const context = canvasOf(box.width * DENSITY, box.height * DENSITY);
    context.scale(DENSITY, DENSITY);
    if (photo) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, box.width, box.height);
    }
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (box.width - width) / 2, (box.height - height) / 2, width, height);
    addPicture(context, box, `${image.src}|${Math.round(box.width)}x${Math.round(box.height)}|${style.objectFit}`, photo);
  }

  /** An icon: either an inline SVG, or a coloured box with the drawing as its mask. */
  async function addIcon(source: string, color: string, box: Box, masked: boolean) {
    const image = await loadImage(source);
    if (!image || !box.width || !box.height) return;
    const context = canvasOf(box.width * DENSITY * 2, box.height * DENSITY * 2);
    context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
    if (masked) {
      context.globalCompositeOperation = "source-in";
      context.fillStyle = color;
      context.fillRect(0, 0, context.canvas.width, context.canvas.height);
    }
    addPicture(context, box, `${source}|${color}|${Math.round(box.width)}`);
  }

  function addText(node: Text, style: CSSStyleDeclaration, behind: Rgb) {
    const color = mix(style.color, behind);
    const content = node.data;
    if (!color || !content.trim()) return;
    const size = Number.parseFloat(style.fontSize);
    const weight = nearestWeight(style.fontWeight);
    const range = node.ownerDocument.createRange();
    const cased = (text: string) => style.textTransform === "uppercase"
      ? text.toLocaleUpperCase()
      : text;
    let line: Extract<Mark, { type: "text" }> | null = null;
    let lineEnd = 0;

    function add(start: number, end: number, set: GlyphSet) {
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = range.getClientRects();
      // A word longer than its line: letter by letter, joined again below.
      if (rects.length > 1 && end - start > 1) {
        for (let index = start; index < end; index++) add(index, index + 1, set);
        return;
      }
      const rect = rects[0];
      if (!rect?.width) return;
      const box = at(rect);
      const text = cased(content.slice(start, end));
      if (set === "other") {
        const context = canvasOf(box.width * DENSITY * 2, box.height * DENSITY * 2);
        context.scale(DENSITY * 2, DENSITY * 2);
        context.font = `${weight} ${size}px ${style.fontFamily}`;
        context.fillStyle = `rgb(${color!.join()})`;
        context.fillText(text, 0, box.height * BASELINE);
        addPicture(context, box, `${text}|${size}|${weight}|${color!.join()}`);
        line = null;
        return;
      }
      if (line && line.set === set && Math.abs(line.y - box.y) < 1) {
        line.text += (start > lineEnd
          ? " "
          : "") + text;
        line.width = box.x + box.width - line.x;
      }
      else {
        line = {
          type: "text",
          ...box,
          text,
          color: color!,
          size,
          weight,
          set,
        };
        marks.push(line);
        keep(box);
      }
      lineEnd = end;
    }
    for (const part of splitText(content)) add(part.start, part.end, part.set);
  }

  function addBorders(style: CSSStyleDeclaration, box: Box, radius: number, behind: Rgb) {
    const sides = (["Top", "Right", "Bottom", "Left"] as const).map((side) => {
      const line = style[`border${side}Style`] === "none"
        ? 0
        : Number.parseFloat(style[`border${side}Width`]);
      return {
        line,
        color: line > 0
          ? mix(style[`border${side}Color`], behind)
          : null,
      };
    });
    const [top, right, bottom, left] = sides as [typeof sides[number], typeof sides[number], typeof sides[number], typeof sides[number]];
    if (radius > 0 && top.color && sides.every(side => side.line === top.line)) {
      marks.push({
        type: "outline",
        x: box.x + top.line / 2,
        y: box.y + top.line / 2,
        width: box.width - top.line,
        height: box.height - top.line,
        color: top.color,
        line: top.line,
        radius: Math.max(0, radius - top.line / 2),
      });
      return;
    }
    const add = (side: typeof top, area: Box) => {
      if (side.color) {
        marks.push({
          type: "fill",
          ...area,
          color: side.color,
          radius: 0,
        });
      }
    };
    add(top, { ...box, height: top.line });
    add(bottom, { ...box, y: box.y + box.height - bottom.line, height: bottom.line });
    add(left, { ...box, width: left.line });
    add(right, { ...box, x: box.x + box.width - right.line, width: right.line });
  }

  async function visit(element: Element, behind: Rgb): Promise<void> {
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.opacity === "0") return;
    const box = at(element.getBoundingClientRect());
    const clipped = style.overflowX !== "visible" || style.overflowY !== "visible";
    // Words only for screen readers.
    if (clipped && box.width <= 1 && box.height <= 1) return;

    const visible = style.visibility === "visible";
    const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
    let surface = behind;
    if (visible && style.display !== "contents") {
      const mask = /^url\("(data:.+)"\)$/.exec(style.maskImage)?.[1];
      if (mask) return addIcon(mask, style.backgroundColor, box, true);
      const fill = mix(style.backgroundColor, behind);
      if (fill) {
        surface = fill;
        if (box.width > 0 && box.height > 0) {
          marks.push({
            type: "fill",
            ...box,
            color: fill,
            radius,
          });
        }
      }
      if (element.tagName === "IMG") return addImage(element as HTMLImageElement, style, box);
      if (element.tagName === "svg") {
        const copy = element.cloneNode(true) as SVGElement;
        copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        copy.setAttribute("width", String(box.width * DENSITY * 2));
        copy.setAttribute("height", String(box.height * DENSITY * 2));
        copy.style.color = `rgb(${(mix(style.color, behind) ?? behind).join()})`;
        const source = `data:image/svg+xml;utf8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
        return addIcon(source, style.color, box, false);
      }
      if (style.breakInside === "avoid" || element.tagName === "TR") keep(box);
    }

    if (clipped) marks.push({ type: "clip", ...box, radius });
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        if (visible) addText(child as Text, style, surface);
      }
      else if (child.nodeType === Node.ELEMENT_NODE) {
        await visit(child as Element, surface);
      }
    }
    if (clipped) marks.push({ type: "unclip", ...box });
    // Last, so a coloured heading never covers the line around its card.
    if (visible) addBorders(style, box, radius, behind);
  }

  await visit(root, [255, 255, 255]);
  return {
    marks,
    blocks,
    width: origin.width,
    height: origin.height,
  };
}
