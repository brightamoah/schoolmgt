/** Rows asked from the server at a time, and shown on one page of a table. */
export const LIST_CHUNK = 200;
export const LIST_PAGE = 20;
/** Pages loaded ahead: the next 200 rows are asked for on page 8 of 10. */
const PAGES_AHEAD = 3;
/** Sorting needs every row in the browser; longer lists keep the order of the server. */
export const SORT_LIMIT = 2_000;

/** How many chunks `length` rows came in. Rows removed on screen do not make a chunk incomplete. */
export function chunksIn(length: number): number {
  return Math.ceil(length / LIST_CHUNK);
}

/** Whether every row is in the browser. */
export function hasAllRows(length: number, total: number): boolean {
  return length >= total || chunksIn(length) * LIST_CHUNK >= total;
}

/** The chunks (from 1) still to load before the first `wanted` rows are there. */
export function missingChunks(length: number, wanted: number, total: number): number[] {
  if (hasAllRows(length, total)) return [];
  const have = chunksIn(length);
  const last = Math.ceil(Math.min(wanted, total) / LIST_CHUNK);
  return Array.from({
    length: Math.max(0, last - have),
  }, (_, index) => have + index + 1);
}

/** The rows a table needs while it shows `page`, a few pages ahead included. */
export function rowsWanted(page: number): number {
  return (page + PAGES_AHEAD) * LIST_PAGE;
}

/** Adds rows that are not in the list yet: something new can push a row to the next chunk. */
export function appendRows<T>(rows: T[], more: T[], id: (row: T) => string): T[] {
  const known = new Set(rows.map(id));
  return [
    ...rows,
    ...more.filter(row => !known.has(id(row))),
  ];
}

function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Whether every word of `search` is somewhere in `texts`, whatever the case or accents. */
export function matchesSearch(texts: (string | null | undefined)[], search: string): boolean {
  const text = plain(texts.filter(Boolean).join(" "));
  return plain(search).split(/\s+/).every(word => text.includes(word));
}
