import type { MailInvoice, PaperSize } from "@athena/contracts";
import type { Buffer } from "node:buffer";
import type { Jpeg } from "./jpeg";
import type { TextStyle } from "./writer";
import { amountColors, formatMoney } from "@athena/contracts";
import { formatDate, learnerFacts, lineAmount } from "../invoiceWords";
import { PdfWriter } from "./writer";

const PAPER: Record<PaperSize, { width: number; height: number; em: number }> = {
  a4: { width: 595.28, height: 841.89, em: 9.75 },
  a5: { width: 419.53, height: 595.28, em: 8.25 },
  letter: { width: 612, height: 792, em: 9.75 },
};
const MARGIN = 34;
const INK = "#18181b";
const BODY = "#3f3f46";
const MUTED = "#71717b";
const LINE = "#e4e4e7";
const SURFACE = "#f4f4f5";
const ZEBRA = "#fafafa";

/** Whether dark text reads better than white on this colour. */
function isLight(hex: string): boolean {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue > 0.25;
}

/**
 * The invoice as a PDF in the school's design. It follows `components/fees/invoiceSheet.vue` in the portal: change
 * both together. `schoolColor` is used until the design has its own colour.
 */
export function invoicePdf(mail: MailInvoice, schoolColor: string, picture: Jpeg | null): Buffer {
  const { invoice, design, school } = mail;
  const paper = PAPER[design.paper_size];
  const em = paper.em;
  const heading = design.heading ?? "Invoice";
  const pdf = new PdfWriter(paper.width, paper.height, `${heading} ${invoice.invoice_number}`, design.show_logo
    ? picture
    : null);
  const left = MARGIN;
  const right = paper.width - MARGIN;
  const bottom = paper.height - MARGIN;
  const width = right - left;
  const accent = design.accent_color ?? schoolColor;
  const colors = amountColors(design, invoice.balance_minor);
  const money = (minor: number) => formatMoney(minor, invoice.currency);
  const modern = design.layout === "modern";
  let y = MARGIN;

  /** Starts a new page when this much does not fit any more. */
  function need(height: number): void {
    if (y + height <= bottom) return;
    pdf.addPage();
    y = MARGIN;
  }
  /** Lines of text from `y` on; moves `y` below them. */
  function paragraph(lines: string[], style: TextStyle, x = left, align: "left" | "center" | "right" = "left"): void {
    for (const line of lines) {
      need(style.size * 1.45);
      pdf.text(line, x, y + style.size * 1.05, style, align);
      y += style.size * 1.45;
    }
  }
  /** Outlines a rectangle with hairline borders. */
  function frame(x: number, top: number, w: number, h: number, stroke = LINE): void {
    pdf.box(x, top, w, 0.75, stroke);
    pdf.box(x, top + h - 0.75, w, 0.75, stroke);
    pdf.box(x, top, 0.75, h, stroke);
    pdf.box(x + w - 0.75, top, 0.75, h, stroke);
  }

  if (modern) {
    modernHeader();
    modernSummary();
    modernTable();
    modernTotalsAndInstructions();
    closing(false);
    return pdf.finish();
  }

  header();
  people();
  table();
  totals();
  closing(true);
  return pdf.finish();

  function modernHeader(): void {
    // Full-width top accent rail.
    pdf.box(0, 0, paper.width, 4.5, accent);
    const contact = design.show_contact
      ? school.contact
      : [];
    const logo = design.show_logo && picture
      ? fit(picture, em * 10, em * 4.6)
      : null;

    const headingText = heading.toUpperCase();
    const headingStyle: TextStyle = { size: em * 0.82, bold: true, color: accent };
    const numberStyle: TextStyle = { size: em * 1.4, bold: true, color: INK };
    const nameStyle: TextStyle = { size: em * 1.6, bold: true, color: INK };
    const contactStyle: TextStyle = { size: em * 0.88, color: MUTED };

    const titleWidth = Math.max(pdf.measure(headingText, headingStyle), pdf.measure(invoice.invoice_number, numberStyle));
    const textLeft = left + (logo
      ? logo.width + em * 1.2
      : 0);
    const textWidth = Math.max(em * 12, right - titleWidth - em * 2 - textLeft);
    const nameLines = pdf.wrap(school.name, textWidth, nameStyle);
    const contactLines = contact.flatMap(line => pdf.wrap(line, textWidth, contactStyle));
    const textHeight = nameLines.length * nameStyle.size * 1.28 + contactLines.length * contactStyle.size * 1.4;
    const height = Math.max(textHeight, logo?.height ?? 0, em * 3.4);

    if (logo) pdf.image(left, y + (height - logo.height) / 2, logo.width, logo.height);
    let line = y + (height - textHeight) / 2;
    for (const text of nameLines) {
      pdf.text(text, textLeft, line + nameStyle.size, nameStyle);
      line += nameStyle.size * 1.28;
    }
    for (const text of contactLines) {
      pdf.text(text, textLeft, line + contactStyle.size, contactStyle);
      line += contactStyle.size * 1.4;
    }

    pdf.text(headingText, right, y + headingStyle.size, headingStyle, "right");
    pdf.text(invoice.invoice_number, right, y + headingStyle.size + em * 1.65, numberStyle, "right");

    y += height + em * 1.8;
  }

  function modernSummary(): void {
    const pad = em * 1.2;
    const split = left + width * 0.58;
    const leftWidth = split - left - pad * 2;
    const micro: TextStyle = { size: em * 0.76, bold: true, color: MUTED };
    const nameStyle: TextStyle = { size: em * 1.35, bold: true, color: INK };
    const factLabel: TextStyle = { size: em * 0.85, color: MUTED };
    const factValue: TextStyle = { size: em * 0.95, bold: true, color: INK };

    const nameLines = pdf.wrap(invoice.learner.name, leftWidth, nameStyle);
    const lFacts = learnerFacts(invoice);
    const leftHeight = pad * 2 + micro.size * 1.5 + nameLines.length * nameStyle.size * 1.3 + lFacts.length * em * 1.45;
    const showBalance = design.show_balance;
    const rightHeight = pad * 2 + em * 3.4 + (showBalance
      ? em * 3.2
      : em * 2.8);
    const height = Math.max(leftHeight, rightHeight);

    need(height);
    pdf.box(left, y, width, height, SURFACE);
    frame(left, y, width, height);
    pdf.box(split, y, 0.75, height, LINE);

    // Left: Bill to
    let ly = y + pad;
    pdf.text("INVOICE FOR", left + pad, ly + micro.size, micro);
    ly += micro.size * 1.65;
    for (const text of nameLines) {
      pdf.text(text, left + pad, ly + nameStyle.size, nameStyle);
      ly += nameStyle.size * 1.3;
    }
    ly += em * 0.3;
    for (const [title, value] of lFacts) {
      pdf.text(`${title}  `, left + pad, ly + em * 0.95, factLabel);
      pdf.text(value, left + pad + pdf.measure(`${title}  `, factLabel), ly + em * 0.95, factValue);
      ly += em * 1.4;
    }

    // Right: Dates & Hero Balance
    let ry = y + pad;
    const dates: [string, string][] = [
      [
        "Issued",
        formatDate(invoice.issued_on),
      ],
      [
        "Due",
        formatDate(invoice.due_on),
      ],
    ];
    for (const [title, value] of dates) {
      pdf.text(title, split + pad, ry + em * 0.9, factLabel);
      pdf.text(value, right - pad, ry + em * 0.9, factValue, "right");
      ry += em * 1.45;
    }
    ry += em * 0.35;
    pdf.box(split + pad, ry, right - split - pad * 2, 0.75, LINE);
    ry += em * 0.75;
    pdf.text(
      showBalance
        ? "OUTSTANDING BALANCE"
        : "TOTAL",
      split + pad,
      ry + micro.size,
      micro,
    );
    ry += micro.size * 1.45;
    pdf.text(
      money(showBalance
        ? invoice.balance_minor
        : invoice.total_minor),
      split + pad,
      ry + em * 1.35,
      {
        size: em * 1.4,
        bold: true,
        color: showBalance
          ? colors.balance
          : INK,
      },
    );

    y += height + em * 1.8;
  }

  function modernTable(): void {
    const padX = em * 1.1;
    const headStyle: TextStyle = { size: em * 0.85, bold: true, color: INK };
    const headMuted: TextStyle = { size: em * 0.85, bold: true, color: MUTED };
    const body: TextStyle = { size: em, color: BODY };

    const headHeight = em * 2.2;
    need(headHeight + em * 2.5);
    const tableStart = y;
    pdf.box(left, y, width, headHeight, SURFACE);
    pdf.text(invoice.title.toUpperCase(), left + padX, y + headHeight * 0.65, headStyle);
    pdf.text("AMOUNT", right - padX, y + headHeight * 0.65, headMuted, "right");
    pdf.box(left, y + headHeight - 0.75, width, 0.75, LINE);
    y += headHeight;

    invoice.lines.forEach((line, rowIndex) => {
      const amount = lineAmount(invoice, line);
      const lines = pdf.wrap(line.description, width - padX * 2 - pdf.measure(amount, body) - em * 1.5, body);
      const height = lines.length * em * 1.45 + em * 1.2;
      if (y + height > bottom) {
        frame(left, tableStart, width, y - tableStart);
        pdf.addPage();
        y = MARGIN;
      }
      if (rowIndex % 2 === 1) pdf.box(left, y, width, height, ZEBRA);
      pdf.text(amount, right - padX, y + em * 1.65, { ...body, bold: true, color: INK }, "right");
      lines.forEach((text, index) => pdf.text(text, left + padX, y + em * 1.65 + index * em * 1.45, body));
      y += height;
      if (rowIndex < invoice.lines.length - 1) pdf.box(left, y, width, 0.75, LINE);
    });
    if (y > tableStart) frame(left, tableStart, width, y - tableStart);
    y += em * 1.6;
  }

  function modernTotalsAndInstructions(): void {
    const showBalance = design.show_balance;
    const hasInstructions = Boolean(design.payment_instructions);
    const body: TextStyle = { size: em * 0.94, color: BODY };
    const micro: TextStyle = { size: em * 0.8, bold: true, color: INK };
    const pad = em * 1.1;

    const totalBoxLeft = hasInstructions
      ? left + width * 0.52
      : left + width * 0.48;
    const totalBoxWidth = right - totalBoxLeft;
    const instrWidth = hasInstructions
      ? totalBoxLeft - left - em * 1.5
      : 0;
    const instrLines = hasInstructions
      ? pdf.wrap(design.payment_instructions!, instrWidth - pad * 2, body)
      : [];

    const totalBodyHeight = showBalance
      ? em * 4.4
      : em * 2.8;
    const totalFootHeight = showBalance
      ? em * 2.9
      : 0;
    const totalHeight = totalBodyHeight + totalFootHeight;
    const instrHeight = hasInstructions
      ? pad * 2 + micro.size * 1.6 + instrLines.length * body.size * 1.45
      : 0;
    const blockHeight = Math.max(totalHeight, instrHeight);
    need(blockHeight);

    const startY = y;

    if (hasInstructions) {
      pdf.box(left, startY, instrWidth, instrHeight, ZEBRA);
      frame(left, startY, instrWidth, instrHeight);
      let iy = startY + pad;
      pdf.text("HOW TO PAY", left + pad, iy + micro.size, micro);
      iy += micro.size * 1.75;
      for (const line of instrLines) {
        pdf.text(line, left + pad, iy + body.size, body);
        iy += body.size * 1.45;
      }
    }

    // Totals box
    let ty = startY + pad;
    if (!showBalance) {
      pdf.text("Total", totalBoxLeft + pad, ty + em * 1.25, { size: em * 1.3, bold: true, color: INK });
      pdf.text(money(invoice.total_minor), right - pad, ty + em * 1.25, { size: em * 1.3, bold: true, color: INK }, "right");
      frame(totalBoxLeft, startY, totalBoxWidth, totalHeight);
    }
    else {
      pdf.text("Total", totalBoxLeft + pad, ty + em, { size: em, bold: true, color: BODY });
      pdf.text(money(invoice.total_minor), right - pad, ty + em, { size: em, bold: true, color: INK }, "right");
      ty += em * 1.75;
      pdf.text("Paid", totalBoxLeft + pad, ty + em, { size: em, bold: true, color: BODY });
      pdf.text(money(invoice.paid_minor), right - pad, ty + em, { size: em, bold: true, color: colors.paid }, "right");

      const footTop = startY + totalBodyHeight;
      pdf.box(totalBoxLeft, footTop, totalBoxWidth, totalFootHeight, SURFACE);
      pdf.box(totalBoxLeft, footTop, totalBoxWidth, 1.5, accent);
      pdf.text("Outstanding balance", totalBoxLeft + pad, footTop + totalFootHeight * 0.65, { size: em * 1.05, bold: true, color: INK });
      pdf.text(money(invoice.balance_minor), right - pad, footTop + totalFootHeight * 0.65, { size: em * 1.3, bold: true, color: colors.balance }, "right");
      frame(totalBoxLeft, startY, totalBoxWidth, totalHeight);
    }

    y = startY + blockHeight + em * 1.2;
  }

  function header(): void {
    const banner = design.layout === "banner";
    const centered = design.layout === "centered";
    const onBanner = isLight(accent)
      ? INK
      : "#ffffff";
    const pad = banner
      ? em * 1.8
      : 0;
    const nameStyle: TextStyle = {
      size: em * 1.7,
      bold: true,
      color: banner
        ? onBanner
        : INK,
    };
    const contactStyle: TextStyle = {
      size: em * 0.9,
      color: banner
        ? onBanner
        : MUTED,
    };
    const titleStyle: TextStyle = { ...nameStyle, size: em * 1.7 };
    const numberStyle: TextStyle = { ...contactStyle, size: em };
    const contact = design.show_contact
      ? school.contact
      : [];

    const logo = design.show_logo && picture
      ? fit(picture, em * 11, em * 5)
      : null;

    if (centered) {
      if (logo) {
        pdf.image(paper.width / 2 - logo.width / 2, y, logo.width, logo.height);
        y += logo.height + em * 0.8;
      }
      paragraph(pdf.wrap(school.name, width, nameStyle), nameStyle, paper.width / 2, "center");
      for (const line of contact) paragraph(pdf.wrap(line, width, contactStyle), contactStyle, paper.width / 2, "center");
      y += em * 0.9;
      paragraph([heading], { ...titleStyle, size: em * 1.4 }, paper.width / 2, "center");
      paragraph([invoice.invoice_number], numberStyle, paper.width / 2, "center");
      y += em * 1.2;
      pdf.box(left, y, width, 0.75, LINE);
      y += em * 2;
      return;
    }

    const titleWidth = Math.max(pdf.measure(heading, titleStyle), pdf.measure(invoice.invoice_number, numberStyle));
    const plate = banner && logo
      ? em * 0.5
      : 0;
    const textLeft = left + pad + (logo
      ? logo.width + plate * 2 + em * 1.2
      : 0);
    const textWidth = Math.max(em * 12, right - pad - titleWidth - em * 2 - textLeft);
    const nameLines = pdf.wrap(school.name, textWidth, nameStyle);
    const contactLines = contact.flatMap(line => pdf.wrap(line, textWidth, contactStyle));
    const textHeight = nameLines.length * nameStyle.size * 1.3 + contactLines.length * contactStyle.size * 1.45;
    const height = Math.max(textHeight, (logo?.height ?? 0) + plate * 2, em * 3.6);
    const top = y + pad;
    if (banner) pdf.box(left, y, width, height + pad * 2, accent);
    if (logo) {
      const logoTop = top + (height - logo.height) / 2;
      if (plate) pdf.box(left + pad, logoTop - plate, logo.width + plate * 2, logo.height + plate * 2, "#ffffff");
      pdf.image(left + pad + plate, logoTop, logo.width, logo.height);
    }
    let line = top + (height - textHeight) / 2;
    for (const text of nameLines) {
      pdf.text(text, textLeft, line + nameStyle.size, nameStyle);
      line += nameStyle.size * 1.3;
    }
    for (const text of contactLines) {
      pdf.text(text, textLeft, line + contactStyle.size, contactStyle);
      line += contactStyle.size * 1.45;
    }
    const titleTop = top + (height - em * 3.3) / 2;
    pdf.text(heading, right - pad, titleTop + em * 1.5, titleStyle, "right");
    pdf.text(invoice.invoice_number, right - pad, titleTop + em * 3.1, numberStyle, "right");
    y += height + pad * 2;
    if (!banner) {
      y += em * 1.3;
      pdf.box(left, y, width, 1.5, accent);
    }
    y += em * 2;
  }

  function people(): void {
    const top = y;
    const label: TextStyle = { size: em * 0.9, color: MUTED };
    const name: TextStyle = { size: em * 1.5, color: INK, bold: true };
    paragraph(["Invoice for"], label);
    paragraph(pdf.wrap(invoice.learner.name, width * 0.58, name), name);
    y += em * 0.2;
    for (const [title, value] of learnerFacts(invoice)) {
      pdf.text(`${title}  `, left, y + em, { size: em, color: MUTED });
      pdf.text(value, left + pdf.measure(`${title}  `, { size: em }), y + em, { size: em, color: INK, bold: true });
      y += em * 1.5;
    }
    const facts: [string, string][] = [
      [
        "Issued",
        formatDate(invoice.issued_on),
      ],
      [
        "Due",
        formatDate(invoice.due_on),
      ],
    ];
    facts.forEach(([title, value], index) => {
      const line = top + em * 1.05 + index * em * 1.6;
      pdf.text(value, right, line, { size: em, color: INK, bold: true }, "right");
      pdf.text(title, right - em * 7.5, line, { size: em, color: MUTED }, "right");
    });
    y += em * 1.5;
  }

  function table(): void {
    const title: TextStyle = { size: em * 1.1, color: INK, bold: true };
    const body: TextStyle = { size: em, color: BODY };
    pdf.text(invoice.title, left, y + em, title);
    pdf.text("Amount", right, y + em, title, "right");
    y += em * 1.7;
    pdf.box(left, y, width, 1.5, accent);
    y += 1.5;
    for (const line of invoice.lines) {
      const amount = lineAmount(invoice, line);
      const lines = pdf.wrap(line.description, width - pdf.measure(amount, body) - em * 2, body);
      const height = lines.length * em * 1.45 + em * 1.1;
      need(height);
      pdf.text(amount, right, y + em * 1.65, { ...body, color: INK }, "right");
      lines.forEach((text, index) => pdf.text(text, left, y + em * 1.65 + index * em * 1.45, body));
      y += height;
      pdf.box(left, y, width, 0.75, LINE);
    }
    y += em * 1.4;
  }

  function totals(): void {
    const from = left + width * 0.45;
    const showBalance = design.show_balance;
    need(em * (showBalance
      ? 7
      : 3));
    const row = (label: string, value: string, style: TextStyle, labelColor = style.color) => {
      pdf.text(label, from, y + style.size, { ...style, color: labelColor });
      pdf.text(value, right, y + style.size, style, "right");
      y += style.size * 1.75;
    };
    if (!showBalance) {
      row("Total", money(invoice.total_minor), { size: em * 1.5, color: INK, bold: true });
      y += em;
      return;
    }
    row("Total", money(invoice.total_minor), { size: em, color: INK, bold: true }, BODY);
    row("Paid", money(invoice.paid_minor), { size: em, color: colors.paid, bold: true }, BODY);
    y += em * 0.3;
    pdf.box(from, y, right - from, 1.5, accent);
    y += em * 0.8;
    row("Outstanding balance", money(invoice.balance_minor), { size: em * 1.35, color: colors.balance, bold: true }, BODY);
    y += em;
  }

  function closing(includeInstructions: boolean): void {
    const body: TextStyle = { size: em, color: BODY };
    if (includeInstructions && design.payment_instructions) {
      const lines = pdf.wrap(design.payment_instructions, width, body);
      need(em * 1.7 + Math.min(lines.length, 3) * em * 1.45);
      paragraph(["How to pay"], { size: em * 1.1, color: INK, bold: true });
      y += em * 0.2;
      paragraph(lines, body);
      y += em;
    }
    if (design.signature_label) {
      need(em * 5);
      y += em * 3;
      pdf.box(right - em * 16, y, em * 16, 0.75, INK);
      y += em * 0.4;
      paragraph([design.signature_label], body, right - em * 8, "center");
      y += em;
    }
    if (design.footer_note) {
      const note: TextStyle = { size: em * 0.9, color: MUTED };
      const lines = pdf.wrap(design.footer_note, width, note);
      const height = lines.length * note.size * 1.45 + em;
      need(height);
      // At the bottom of the page, as on a letterhead.
      y = bottom - height;
      pdf.box(left, y, width, 0.75, LINE);
      y += em;
      paragraph(lines, note, paper.width / 2, "center");
    }
  }
}

function fit(picture: Jpeg, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / picture.width, maxHeight / picture.height);
  return { width: picture.width * scale, height: picture.height * scale };
}
