/** One CSV cell. A leading `=`, `+`, `-` or `@` is defused, so a spreadsheet never runs it as a formula. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value)
    ? `'${value}`
    : value;
  return `"${safe.replaceAll("\"", "\"\"")}"`;
}

export function toCsv(rows: readonly (readonly string[])[]): string {
  return rows.map(row => row.map(cell).join(",")).join("\r\n");
}

/** Saves text as a file. The mark at the start makes Excel read accents correctly. */
export function downloadText(content: string, fileName: string, type: string): void {
  downloadFile(new Blob([`\uFEFF${content}`], { type }), fileName);
}

export function downloadFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
