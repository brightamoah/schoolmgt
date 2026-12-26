/** A copy of the list with one entry moved to another position. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const result = [...items];
  if (from < 0 || to < 0 || from >= result.length || to >= result.length) return result;
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}
