import type { FileSheet } from "./workbook";

/** Finds the entries in a sheet, by the hidden row of keys our templates have or by its headings. */

export interface SheetTable {
  header: string[];
  /** What each column holds, when the sheet comes from our template; null for a column people added. */
  keys: (string | null)[] | null;
  /** Lines with something in them; `row` is the line number the spreadsheet shows. */
  lines: { row: number; cells: string[] }[];
}

function linesAfter(rows: string[][], index: number): SheetTable["lines"] {
  return rows.flatMap((cells, at) => at > index && cells?.some(cell => cell)
    ? [
        { row: at + 1, cells },
      ]
    : []);
}

/** The table people filled in on our template for `key`, wherever the sheet is and whatever its name. */
export function templateTable(sheets: FileSheet[], key: string): SheetTable | null {
  const prefix = `${key}.`;
  for (const { rows } of sheets) {
    const at = rows.slice(0, 20).findIndex(row => row?.filter(cell => cell?.startsWith(prefix)).length > 1);
    if (at === -1) continue;
    const keys = rows[at]!.map(cell => cell?.startsWith(prefix)
      ? cell.slice(prefix.length)
      : null);
    // The headings stand above the examples, which stand above the keys.
    const header = Array.from(rows[at - 2] ?? [], cell => (cell ?? "").replace(/\s*\*$/, ""));
    return {
      header,
      keys,
      lines: linesAfter(rows, at),
    };
  }
  return null;
}

/** The first sheet with a table on it: its headings are the first line with more than one cell. */
export function firstTable(sheets: FileSheet[]): SheetTable | null {
  for (const { rows } of sheets) {
    const at = rows.findIndex(row => row?.filter(Boolean).length > 1);
    const lines = at === -1
      ? []
      : linesAfter(rows, at);
    if (lines.length > 0) {
      return {
        header: Array.from(rows[at]!, cell => cell ?? ""),
        keys: null,
        lines,
      };
    }
  }
  return null;
}

/** The answers on a form sheet of our template, by key; null when the file has no such sheet. */
export function templateForm(sheets: FileSheet[], key: string): Record<string, { row: number; value: string }> | null {
  const prefix = `${key}.`;
  for (const { rows } of sheets) {
    const answers = rows.flatMap((row, index) => row?.[0]?.startsWith(prefix)
      ? [
          [
            row[0].slice(prefix.length),
            { row: index + 1, value: row[2]?.trim() ?? "" },
          ],
        ]
      : []);
    if (answers.length > 0) return Object.fromEntries(answers);
  }
  return null;
}
