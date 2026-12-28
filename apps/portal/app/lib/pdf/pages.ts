export type Block = { top: number; bottom: number };

/**
 * Where each page starts, for content `height` tall on pages of `pageHeight`. A cut never goes through a
 * block (a line of text, a table row, a picture) unless the block is taller than a whole page.
 */
export function pageStarts(blocks: Block[], height: number, pageHeight: number): number[] {
  const starts = [0];
  // Half a pixel of rounding must not add an empty page.
  while (height - starts.at(-1)! > pageHeight + 0.5) {
    const start = starts.at(-1)!;
    const limit = start + pageHeight;
    let cut = limit;
    for (let moved = true; moved;) {
      moved = false;
      for (const block of blocks) {
        if (block.top < cut - 0.5 && block.bottom > cut + 0.5 && block.bottom - block.top <= pageHeight) {
          cut = block.top;
          moved = true;
        }
      }
    }
    starts.push(cut > start + 1
      ? cut
      : limit);
  }
  return starts;
}
