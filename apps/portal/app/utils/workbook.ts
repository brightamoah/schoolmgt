/**
 * Reads the visible sheets of an Excel file (.xlsx), or a text file (.csv, .txt), as rows of text. An
 * .xlsx file is a zip of XML files, which browsers can unpack and read themselves, so this needs no
 * package. Dates arrive as Excel's day numbers; `readSheetDate()` understands them.
 */
export const SHEET_FILE_LIMIT = 5 * 1024 * 1024;
/** A small zip can unpack into something huge; stop long before the browser does. */
const UNPACKED_LIMIT = 60 * 1024 * 1024;

export class SheetFileError extends Error {}

/** Splits CSV or copied cells into rows. The separator is whichever the first line uses most. */
export function parseCells(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const firstLine = source.split(/\r?\n/, 1)[0] ?? "";
  const separator = ["\t", ",", ";"]
    .map(mark => ({ mark, count: firstLine.split(mark).length }))
    .sort((a, b) => b.count - a.count)[0]!
    .mark;

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    // Our own exports put an apostrophe before cells a spreadsheet would run as a formula.
    row.push(cell.trim().replace(/^'(?=[=+\-@])/, ""));
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let index = 0; index < source.length; index++) {
    const char = source[index]!;
    if (quoted) {
      if (char !== "\"") {
        cell += char;
      }
      else if (source[index + 1] === "\"") {
        cell += char;
        index++;
      }
      else {
        quoted = false;
      }
    }
    else if (char === "\"" && cell.trim() === "") {
      cell = "";
      quoted = true;
    }
    else if (char === separator) {
      endCell();
    }
    else if (char === "\n") {
      endRow();
    }
    else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell !== "" || row.length > 0) endRow();
  return rows;
}

/** Excel saves CSV files in several encodings, depending on the menu item people picked. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }
  catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

type ZipEntry = { method: number; size: number; offset: number };

function zipEntries(view: DataView): Map<string, ZipEntry> {
  let end = view.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054B50) end--;
  if (end < 0) throw new SheetFileError("No zip directory.");

  const entries = new Map<string, ZipEntry>();
  let at = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0; count--) {
    if (view.getUint32(at, true) !== 0x02014B50) throw new SheetFileError("Damaged zip directory.");
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset + at + 46, nameLength));
    entries.set(name, {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

async function unzip(view: DataView, entry: ZipEntry): Promise<string> {
  const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true);
  const packed = new Uint8Array(view.buffer as ArrayBuffer, view.byteOffset + start, entry.size);
  if (entry.method === 0) return new TextDecoder().decode(packed);
  if (entry.method !== 8) throw new SheetFileError("Unknown compression.");

  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder = new TextDecoder();
  let text = "";
  let total = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    total += part.value.byteLength;
    if (total > UNPACKED_LIMIT) {
      await reader.cancel();
      throw new SheetFileError("Too large.");
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}

function elements(parent: Document | Element, name: string): Element[] {
  return [
    ...parent.getElementsByTagNameNS("*", name),
  ];
}

/** `AB12` → 27: the column's position, from 0. */
function columnIndex(reference: string): number {
  let index = 0;
  for (const letter of reference.replace(/\d+$/, "")) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

/** Text of a cell or shared string, without the reading aids some Asian files carry. */
function textIn(element: Element): string {
  return elements(element, "t")
    .filter(item => item.parentElement?.localName !== "rPh")
    .map(item => item.textContent ?? "")
    .join("");
}

/** A sheet of a file. `rows[0]` is line 1, so an entry can be found again in the spreadsheet. */
export interface FileSheet {
  name: string;
  rows: string[][];
}

/** The last line Excel has; anything beyond our limits is not a list of learners. */
const LINE_LIMIT = 20_000;

async function readWorkbook(bytes: Uint8Array): Promise<FileSheet[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries = zipEntries(view);
  const xml = async (name: string): Promise<Document | null> => {
    const entry = entries.get(name);
    return entry
      ? new DOMParser().parseFromString(await unzip(view, entry), "application/xml")
      : null;
  };

  const workbook = await xml("xl/workbook.xml");
  const links = await xml("xl/_rels/workbook.xml.rels");
  const visible = workbook
    ? elements(workbook, "sheet").filter(sheet => !sheet.getAttribute("state")?.toLowerCase().includes("hidden"))
    : [];

  const sharedFile = await xml("xl/sharedStrings.xml");
  const shared = sharedFile
    ? elements(sharedFile, "si").map(textIn)
    : [];

  const readRow = (row: Element): string[] => {
    const cells: string[] = [];
    for (const cell of elements(row, "c")) {
      const reference = cell.getAttribute("r");
      const column = reference
        ? columnIndex(reference)
        : cells.length;
      if (column > 500) continue;
      const type = cell.getAttribute("t");
      const raw = elements(cell, "v")[0]?.textContent ?? "";
      while (cells.length < column) cells.push("");
      cells[column] = (type === "s"
        ? shared[Number(raw)] ?? ""
        : type === "inlineStr"
          ? textIn(cell)
          : type === "e"
            ? ""
            : raw).trim();
    }
    return cells;
  };

  const sheets: FileSheet[] = [];
  for (const entry of visible) {
    const id = entry.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const target = links && elements(links, "Relationship").find(link => link.getAttribute("Id") === id)?.getAttribute("Target");
    const sheet = target && await xml(target.startsWith("/")
      ? target.slice(1)
      : `xl/${target}`);
    if (!sheet) continue;
    const rows: string[][] = [];
    for (const row of elements(sheet, "row")) {
      // Excel leaves empty lines out of the file.
      const line = Number(row.getAttribute("r")) || rows.length + 1;
      if (line > LINE_LIMIT) break;
      while (rows.length < line - 1) rows.push([]);
      rows[line - 1] = readRow(row);
    }
    sheets.push({ name: entry.getAttribute("name") ?? "", rows });
  }
  if (sheets.length === 0) throw new SheetFileError("No sheet.");
  return sheets;
}

/** The visible sheets of a chosen file. Throws `SheetFileError` when it is not a spreadsheet. */
export async function readSheetFile(file: File): Promise<FileSheet[]> {
  if (file.size > SHEET_FILE_LIMIT) throw new SheetFileError("Too large.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Trust the first bytes, not the name: `PK` starts a zip.
  if (bytes[0] === 0x50 && bytes[1] === 0x4B) {
    try {
      return await readWorkbook(bytes);
    }
    catch (error) {
      throw error instanceof SheetFileError
        ? error
        : new SheetFileError("Damaged file.");
    }
  }
  // Zero bytes never appear in ordinary text, but do in the old .xls format, pictures and PDFs.
  const isUtf16 = bytes[0] === 0xFF && bytes[1] === 0xFE;
  if (!isUtf16 && bytes.subarray(0, 4096).includes(0)) throw new SheetFileError("Not a spreadsheet.");
  return [
    {
      name: "",
      rows: parseCells(decodeText(bytes)),
    },
  ];
}
