import type { PdfOptions } from "~/lib/pdf";

/** A report card always fits one A4 sheet: laid out a little wider, and smaller when it is still too tall. */
export const REPORT_CARD_PDF: Omit<PdfOptions, "title" | "onProgress"> = {
  margin: 14,
  layoutWidth: 860,
  onePage: true,
};
