import type { MailReceipt, ReceiptPaperSize } from "@athena/contracts";
import type { Buffer } from "node:buffer";
import type { Jpeg } from "./jpeg";
import type { TextStyle } from "./writer";
import { amountColors, formatMoney } from "@athena/contracts";
import { formatDate, PAYMENT_METHODS } from "../invoiceWords";
import { BODY, fit, INK, isLight, LINE, MUTED } from "./parts";
import { PdfWriter } from "./writer";

/** `height: null` is a roll: the page ends where the receipt ends. */
const PAPER: Record<ReceiptPaperSize, { width: number; height: number | null; em: number; dashes: number; narrow: boolean }> = {
  a4: {
    width: 595.28,
    height: 841.89,
    em: 9.75,
    dashes: 54,
    narrow: false,
  },
  letter: {
    width: 612,
    height: 792,
    em: 9.75,
    dashes: 54,
    narrow: false,
  },
  a5: {
    width: 419.53,
    height: 595.28,
    em: 9,
    dashes: 42,
    narrow: false,
  },
  a6: {
    width: 297.64,
    height: 419.53,
    em: 7.875,
    dashes: 30,
    narrow: true,
  },
  thermal_80: {
    width: 226.77,
    height: null,
    em: 7.5,
    dashes: 24,
    narrow: true,
  },
};
/** The longest page a PDF may have. Every receipt is measured on it first. */
const LONGEST = 14_400;
/** How far the text may shrink to keep a receipt on one page. Longer ones continue on another page. */
const SCALES = [
  1,
  0.92,
  0.84,
  0.76,
];
const DASH = "#a1a1aa";

type Row = { label: string; value: string; sub?: string };

/**
 * The receipt as a PDF in the school's design and receipt paper size. It follows `components/fees/receipt.vue` in
 * the portal: change both together. `schoolColor` is used until the design has its own colour.
 */
export function receiptPdf(mail: MailReceipt, schoolColor: string, picture: Jpeg | null): Buffer {
  const paper = PAPER[mail.design.receipt_paper_size];
  const page = (height: number) => new PdfWriter(paper.width, height, `Payment receipt ${mail.payment.receipt_number}`, mail.design.show_logo
    ? picture
    : null);
  const measure = (scale: number) => Math.ceil(draw(page(LONGEST), null, scale, mail, schoolColor, picture));
  if (paper.height === null) {
    const pdf = page(measure(1));
    draw(pdf, null, 1, mail, schoolColor, picture);
    return pdf.finish();
  }
  const { height } = paper;
  const pdf = page(height);
  draw(pdf, height, SCALES.find(scale => measure(scale) <= height) ?? 1, mail, schoolColor, picture);
  return pdf.finish();
}

/** Draws the receipt and returns where it ends. Without a `pageHeight` it is one page, however long. */
function draw(pdf: PdfWriter, pageHeight: number | null, scale: number, mail: MailReceipt, schoolColor: string, picture: Jpeg | null): number {
  const { payment, design, school, owed_minor: owed } = mail;
  const { width: pageWidth, dashes, narrow, ...paper } = PAPER[design.receipt_paper_size];
  const em = paper.em * scale;
  const padX = em * (narrow
    ? 1.5
    : 2.6);
  const padBottom = em * 1.8;
  const left = padX;
  const right = pageWidth - padX;
  const width = right - left;
  const middle = pageWidth / 2;
  const bottom = pageHeight === null
    ? Infinity
    : pageHeight - padBottom;
  const accent = design.accent_color ?? schoolColor;
  const colors = amountColors(design, owed);
  const money = (minor: number) => formatMoney(minor, payment.currency);
  const contact = design.show_contact
    ? school.contact
    : [];
  const logo = design.show_logo && picture
    ? fit(picture, em * 8, em * 3.8)
    : null;
  /** What no invoice has used yet. */
  const unused = payment.amount_minor - payment.allocations.reduce((sum, item) => sum + item.amount_minor, 0);
  let y = 0;

  if (design.layout === "modern") modern();
  else standard();
  return y + padBottom;

  /** Starts a new page when this much does not fit any more. */
  function need(height: number): void {
    if (y + height <= bottom) return;
    pdf.addPage();
    y = em * 2;
  }
  /** Lines of text from `y` on; moves `y` below them. */
  function lines(texts: string[], style: TextStyle, x = left, align: "left" | "center" | "right" = "left", leading = 1.4): void {
    for (const text of texts) {
      pdf.text(text, x, y + style.size * 1.02, style, align);
      y += style.size * leading;
    }
  }
  /** One line that gets smaller rather than leaving the paper. */
  function fitted(text: string, style: TextStyle, room: number): TextStyle {
    return {
      ...style,
      size: Math.min(style.size, style.size * room / pdf.measure(text, style)),
    };
  }
  function tearLine(): void {
    const dash = em * 0.6;
    const step = (width - dash) / (dashes - 1);
    for (let index = 0; index < dashes; index++) pdf.box(left + index * step, y, dash, 0.75, DASH);
  }

  function standard(): void {
    banner();
    y += em * 1.8;
    const amount = money(payment.amount_minor);
    lines(["Amount received"], { size: em, color: MUTED }, middle, "center", 1.5);
    lines([amount], fitted(amount, {
      size: em * (narrow
        ? 2.4
        : 3.2),
      bold: true,
      color: colors.paid,
    }, width), middle, "center", 1.25);
    y += em * 1.8;
    tearLine();
    y += em * 1.6;
    details();
    y += em * 1.6;
    paidFor({ size: em, bold: true, color: INK }, "Paid for", "Amount", accent, 1.5);
    need(em * 3.6);
    y += em;
    totalRow("Balance remaining", money(owed), { size: em * 1.15, bold: true, color: INK }, { size: em * 1.15, bold: true, color: colors.balance });
    y += em;

    const signature = design.signature_label;
    closing((signature
      ? em * 6.6
      : em * 2.2) + em * 1.4, () => {
      if (signature) {
        y += em * 3;
        sign(signature, right - em * 7.5, em * 15);
        y += em * 1.6;
      }
      thanks();
    });
  }

  function banner(): void {
    const color = isLight(accent)
      ? INK
      : "#ffffff";
    const padY = em * (narrow
      ? 1.2
      : 1.8);
    const nameStyle: TextStyle = { size: em * 1.45, bold: true, color };
    const smallStyle: TextStyle = { size: em * 0.85, color };
    const numberStyle: TextStyle = { size: em, color };
    const plate = em * 0.4;
    const title = "Payment receipt";
    const number = payment.receipt_number;
    const drawLogo = (x: number, top: number) => {
      if (!logo) return;
      pdf.box(x, top, logo.width + plate * 2, logo.height + plate * 2, "#ffffff");
      pdf.image(x + plate, top + plate, logo.width, logo.height);
    };
    const nameHeight = nameStyle.size * 1.28;
    const smallHeight = smallStyle.size * 1.55;

    if (narrow) {
      const names = pdf.wrap(school.name, width, nameStyle);
      const details = contact.flatMap(line => pdf.wrap(line, width, smallStyle));
      const numbers = pdf.wrap(number, width, numberStyle);
      const logoHeight = logo
        ? logo.height + plate * 2 + em * 0.6
        : 0;
      const height = padY * 2 + logoHeight + names.length * nameHeight + details.length * smallHeight
        + em * 0.8 + nameHeight + numbers.length * em * 1.5;
      pdf.box(0, 0, pageWidth, height, accent);
      y = padY;
      if (logo) drawLogo(middle - logo.width / 2 - plate, y);
      y += logoHeight;
      lines(names, nameStyle, middle, "center", 1.28);
      lines(details, smallStyle, middle, "center", 1.55);
      y += em * 0.8;
      lines([title], nameStyle, middle, "center", 1.28);
      lines(numbers, numberStyle, middle, "center", 1.5);
      y = height;
      return;
    }

    const numberFit = fitted(number, numberStyle, width * 0.45);
    const titleWidth = Math.max(pdf.measure(title, nameStyle), pdf.measure(number, numberFit));
    const textLeft = left + (logo
      ? logo.width + plate * 2 + em * 1.1
      : 0);
    const textWidth = Math.max(em * 8, right - titleWidth - em * 2 - textLeft);
    const names = pdf.wrap(school.name, textWidth, nameStyle);
    const details = contact.flatMap(line => pdf.wrap(line, textWidth, smallStyle));
    const textHeight = names.length * nameHeight + details.length * smallHeight;
    const inner = Math.max(textHeight, logo
      ? logo.height + plate * 2
      : 0, em * 3.5);
    pdf.box(0, 0, pageWidth, inner + padY * 2, accent);
    if (logo) drawLogo(left, padY + (inner - logo.height) / 2 - plate);
    y = padY + (inner - textHeight) / 2;
    lines(names, nameStyle, textLeft, "left", 1.28);
    lines(details, smallStyle, textLeft, "left", 1.55);
    y = padY + (inner - em * 3.4) / 2;
    lines([title], nameStyle, right, "right", 1.28);
    y += em * 0.1;
    lines([number], numberFit, right, "right", 1.5);
    y = inner + padY * 2;
  }

  /** Who it is for, and how it was paid. Side by side, or below each other on narrow paper. */
  function details(): void {
    const top = y;
    const column = narrow
      ? width
      : (width - em * 2.4) / 2;
    const nameStyle: TextStyle = { size: em * 1.35, bold: true, color: INK };
    lines(["Received for"], { size: em * 0.9, color: MUTED }, left, "left", 1.55);
    lines(pdf.wrap(payment.learner.name, column, nameStyle), nameStyle, left, "left", 1.35);
    y += em * 0.2;
    if (payment.learner.class_name) lines(pdf.wrap(payment.learner.class_name, column, { size: em, bold: true }), { size: em, bold: true, color: INK }, left, "left", 1.6);
    lines(pdf.wrap(payment.learner.admission_number, column, { size: em }), { size: em, color: MUTED }, left, "left", 1.5);
    const end = y;

    if (narrow) y += em * 1.2;
    else y = top;
    const from = right - column;
    const labelStyle: TextStyle = { size: em, color: MUTED };
    const valueStyle: TextStyle = { size: em, bold: true, color: INK };
    const facts: Row[] = [
      {
        label: "Date received",
        value: formatDate(payment.received_on),
      },
      { label: "Paid by", value: PAYMENT_METHODS[payment.method] },
      { label: "Reference", value: payment.reference ?? "" },
      { label: "Received from", value: payment.paid_by ?? "" },
    ];
    for (const { label, value } of facts.filter(fact => fact.value)) {
      pdf.text(label, from, y + em * 1.02, labelStyle);
      lines(pdf.wrap(value, column - pdf.measure(label, labelStyle) - em, valueStyle), valueStyle, right, "right", 1.5);
      y += em * 0.4;
    }
    y = Math.max(y, end);
  }

  /** The invoices this payment settled, and what is left as credit. */
  function paidFor(head: TextStyle, title: string, amount: string, rule: string, thickness: number): void {
    const titleStyle: TextStyle = { size: em, bold: true, color: INK };
    const numberStyle: TextStyle = { size: em * 0.88, color: MUTED };
    const rows: (Row & { plain?: boolean })[] = [
      ...payment.allocations.map(item => ({
        label: item.title,
        sub: item.invoice_number,
        value: money(item.amount_minor),
      })),
      ...(unused > 0
        ? [
            {
              label: "Credit balance",
              value: money(unused),
              plain: true,
            },
          ]
        : []),
    ];
    if (rows.length === 0) return;
    need(em * 6);
    pdf.text(title, left, y + em * 1.2, head);
    pdf.text(amount, right, y + em * 1.2, head, "right");
    y += em * 1.95;
    pdf.box(left, y, width, thickness, rule);
    y += thickness;
    for (const row of rows) {
      const style: TextStyle = row.plain
        ? { size: em, color: BODY }
        : titleStyle;
      const room = width - pdf.measure(row.value, { size: em, bold: true }) - em;
      const names = pdf.wrap(row.label, room, style);
      const numbers = row.sub
        ? pdf.wrap(row.sub, room, numberStyle)
        : [];
      need(em * 1.2 + names.length * em * 1.45 + numbers.length * em * 1.3);
      y += em * 0.6;
      pdf.text(row.value, right, y + em * 1.02, { size: em, bold: true, color: INK }, "right");
      lines(names, style, left, "left", 1.45);
      lines(numbers, numberStyle, left, "left", 1.48);
      y += em * 0.6;
      pdf.box(left, y, width, 0.75, LINE);
    }
  }

  function totalRow(label: string, value: string, labelStyle: TextStyle, valueStyle: TextStyle): void {
    const style = fitted(value, valueStyle, width - pdf.measure(label, labelStyle) - em);
    const size = Math.max(labelStyle.size, style.size);
    pdf.text(label, left, y + size * 1.02, labelStyle);
    pdf.text(value, right, y + size * 1.02, style, "right");
    y += size * 1.4;
  }

  /** The last part. On paper with a fixed height it sits at the bottom, as on screen. */
  function closing(height: number, content: () => void): void {
    need(height);
    if (pageHeight !== null) y = bottom - height;
    content();
  }
  function sign(label: string, center: number, length: number): void {
    pdf.box(center - length / 2, y, length, 0.75, INK);
    y += em * 0.4;
    lines([label], fitted(label, { size: em, color: BODY }, length), center, "center", 1.4);
  }
  function thanks(): void {
    pdf.box(left, y, width, 0.75, LINE);
    y += em * 0.9;
    lines(["Keep this receipt as proof of payment."], { size: em * 0.92, color: MUTED }, middle, "center", 1.4);
  }

  function modern(): void {
    pdf.box(0, 0, pageWidth, 2.25, accent);
    y = 2.25 + em * (narrow
      ? 1.4
      : 2.1);
    modernHeader();
    y += em * 1.2;
    pdf.box(left, y, width, 0.75, LINE);
    modernRows();
    y += em * 1.2;
    paidFor({ size: em * 0.82, bold: true, color: MUTED }, "PAID FOR", "AMOUNT", DASH, 0.75);
    need(em * 8);
    y += em * 1.2;
    pdf.box(left, y, width, 1.5, accent);
    y += em * 0.95;
    totalRow("Amount received", money(payment.amount_minor), { size: em * 1.05, bold: true, color: INK }, { size: em * 1.55, bold: true, color: colors.paid });
    y += em * 0.45;
    pdf.box(left, y, width, 0.75, LINE);
    y += em * 0.6;
    totalRow("Balance remaining", money(owed), { size: em * 0.95, color: MUTED }, { size: em * 1.08, bold: true, color: colors.balance });
    y += em * 1.4;
    tearLine();
    y += em * 1.5;

    const signature = design.signature_label;
    const stacked = narrow && Boolean(signature);
    closing(em * (stacked
      ? 7.6
      : 3.4) + em * 2.4, () => {
      const stamp = "PAID";
      const stampStyle: TextStyle = { size: em * 0.82, bold: true, color: colors.paid };
      const stampWidth = pdf.measure(stamp, stampStyle) + em * 1.5;
      const stampHeight = em * 1.7;
      const signTop = y + em * (stacked
        ? 5
        : 1.4);
      const stampLeft = stacked
        ? middle - stampWidth / 2
        : left;
      const stampTop = stacked
        ? y
        : y + em * 1.4;
      frame(stampLeft, stampTop, stampWidth, stampHeight, colors.paid);
      pdf.text(stamp, stampLeft + stampWidth / 2, stampTop + em * 1.14, stampStyle, "center");
      if (signature) {
        y = signTop;
        sign(signature, stacked
          ? middle
          : right - em * 7, em * 14);
      }
      y = signTop + em * 2.6;
      thanks();
    });
  }

  function frame(x: number, top: number, w: number, h: number, color: string): void {
    pdf.box(x, top, w, 1.5, color);
    pdf.box(x, top + h - 1.5, w, 1.5, color);
    pdf.box(x, top, 1.5, h, color);
    pdf.box(x + w - 1.5, top, 1.5, h, color);
  }

  function modernHeader(): void {
    const nameStyle: TextStyle = {
      size: em * (narrow
        ? 1.25
        : 1.4),
      bold: true,
      color: INK,
    };
    const smallStyle: TextStyle = { size: em * 0.84, color: MUTED };
    const titleStyle: TextStyle = { size: em * 0.88, bold: true, color: accent };
    const numberStyle: TextStyle = { size: em * 1.15, bold: true, color: INK };
    const title = "PAYMENT RECEIPT";
    const number = payment.receipt_number;

    if (narrow) {
      if (logo) {
        const small = fit(picture!, em * 7, em * 3.2);
        pdf.image(middle - small.width / 2, y, small.width, small.height);
        y += small.height + em * 0.6;
      }
      lines(pdf.wrap(school.name, width, nameStyle), nameStyle, middle, "center", 1.28);
      lines(contact.flatMap(line => pdf.wrap(line, width, smallStyle)), smallStyle, middle, "center", 1.55);
      y += em * 0.7;
      pdf.box(left, y, width, 0.75, LINE);
      y += em * 0.7;
      lines([title], titleStyle, middle, "center", 1.6);
      lines(pdf.wrap(number, width, numberStyle), numberStyle, middle, "center", 1.28);
    }
    else {
      const top = y;
      const numberFit = fitted(number, numberStyle, width * 0.45);
      const titleWidth = Math.max(pdf.measure(title, titleStyle), pdf.measure(number, numberFit));
      const textLeft = left + (logo
        ? logo.width + em
        : 0);
      const textWidth = Math.max(em * 8, right - titleWidth - em * 1.8 - textLeft);
      const names = pdf.wrap(school.name, textWidth, nameStyle);
      const details = contact.flatMap(line => pdf.wrap(line, textWidth, smallStyle));
      const textHeight = names.length * nameStyle.size * 1.28 + details.length * smallStyle.size * 1.55;
      const height = Math.max(textHeight, logo?.height ?? 0, em * 3.2);
      if (logo) pdf.image(left, top + (height - logo.height) / 2, logo.width, logo.height);
      y = top + (height - textHeight) / 2;
      lines(names, nameStyle, textLeft, "left", 1.28);
      lines(details, smallStyle, textLeft, "left", 1.55);
      y = top;
      lines([title], titleStyle, right, "right", 1.6);
      lines([number], numberFit, right, "right", 1.28);
      y = top + height;
    }
    y += em * 1.2;
    pdf.box(left, y, width, 1.5, accent);
  }

  function modernRows(): void {
    const labelStyle: TextStyle = { size: em * 0.9, color: MUTED };
    const valueStyle: TextStyle = { size: em, bold: true, color: INK };
    const subStyle: TextStyle = { size: em * 0.86, color: MUTED };
    const rows: Row[] = [
      { label: "Received from", value: payment.paid_by ?? "" },
      {
        label: "Received for",
        value: payment.learner.name,
        sub: [payment.learner.class_name, payment.learner.admission_number].filter(Boolean).join(" · "),
      },
      {
        label: "Date received",
        value: formatDate(payment.received_on),
      },
      {
        label: "Paid by",
        value: PAYMENT_METHODS[payment.method],
        ...(payment.reference
          ? { sub: `Reference: ${payment.reference}` }
          : {}),
      },
    ];
    for (const { label, value, sub } of rows.filter(row => row.value)) {
      const room = width - pdf.measure(label, labelStyle) - em * 1.2;
      y += em * 0.6;
      pdf.text(label, left, y + em * 1.02, labelStyle);
      lines(pdf.wrap(value, room, valueStyle), valueStyle, right, "right", 1.45);
      if (sub) lines(pdf.wrap(sub, room, subStyle), subStyle, right, "right", 1.5);
      y += em * 0.6;
      pdf.box(left, y, width, 0.75, LINE);
    }
  }
}
