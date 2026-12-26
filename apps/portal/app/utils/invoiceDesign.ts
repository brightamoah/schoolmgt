import type { InvoiceDesign, PaperSize } from "@athena/contracts";

/** Widths in CSS pixels (96 per inch), and what `@page` calls each size. */
export const PAPER: Record<PaperSize, { width: number; css: string }> = {
  a4: { width: 794, css: "A4" },
  a5: { width: 559, css: "A5" },
  letter: { width: 816, css: "letter" },
};

/** Whether dark text reads better than white on `#rrggbb` or `oklch(L C H)`. */
export function needsDarkText(color: string): boolean {
  const oklch = /^oklch\(([\d.]+)/.exec(color);
  if (oklch) return Number(oklch[1]) > 0.7;

  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(color.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.25;
}

/** Blank text means "not set", as the server stores it. */
export function normaliseDesign(design: InvoiceDesign): InvoiceDesign {
  return {
    ...design,
    heading: design.heading?.trim() || null,
    payment_instructions: design.payment_instructions?.trim() || null,
    footer_note: design.footer_note?.trim() || null,
    signature_label: design.signature_label?.trim() || null,
  };
}
