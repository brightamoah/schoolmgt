/** Reads marks people paste or open from a spreadsheet: one line per learner, with their admission number. */

export type ImportedMark = { learnerId: string; score: number };
export type MarkProblem = { row: number; text: string; reason: "unknown" | "score" | "repeated" };

type Line = { row: number; cells: string[] };

function normal(value: string | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

/** `12,5` and `12.5` are the same mark; anything else that is not a plain number is refused. */
export function readScore(value: string | undefined): number | null {
  const text = (value ?? "").trim().replace(",", ".");
  return /^\d+(?:\.\d+)?$/.test(text)
    ? Number(text)
    : null;
}

/** The column that holds a known admission number most often; -1 when none does. */
function admissionColumn(lines: Line[], known: ReadonlyMap<string, string>): number {
  const hits = new Map<number, number>();
  for (const { cells } of lines) {
    cells.forEach((cell, index) => {
      if (known.has(normal(cell))) hits.set(index, (hits.get(index) ?? 0) + 1);
    });
  }
  return [...hits].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
}

/** The last column where the learners' lines hold numbers, so names and classes in between do not matter. */
function scoreColumn(lines: Line[], admission: number): number {
  const width = Math.max(0, ...lines.map(line => line.cells.length));
  for (let index = width - 1; index >= 0; index--) {
    if (index !== admission && lines.some(line => readScore(line.cells[index]) !== null)) return index;
  }
  return -1;
}

export function readMarks(
  rows: string[][],
  learners: readonly { learner_id: string; admission_number: string }[],
  maxScore: number,
): { marks: ImportedMark[]; problems: MarkProblem[] } | null {
  const known = new Map(learners.map(learner => [
    normal(learner.admission_number),
    learner.learner_id,
  ]));
  const lines = rows
    .map((cells, index) => ({
      row: index + 1,
      cells: Array.from(cells ?? [], cell => cell ?? ""),
    }))
    .filter(line => line.cells.some(cell => cell.trim()));
  const admission = admissionColumn(lines, known);
  if (admission === -1) return null;
  const learnerLines = lines.filter(line => known.has(normal(line.cells[admission])));
  const score = scoreColumn(learnerLines, admission);
  if (score === -1) return null;

  const marks = new Map<string, number>();
  const problems: MarkProblem[] = [];
  const first = learnerLines[0]!.row;
  for (const { row, cells } of lines) {
    const number = normal(cells[admission]);
    const learnerId = known.get(number);
    if (!learnerId) {
      // Titles and headings stand above the first learner.
      if (row > first && number) problems.push({ row, text: number, reason: "unknown" });
      continue;
    }
    // Nothing entered is not zero: the mark stays as it is.
    if (!cells[score]?.trim()) continue;
    const value = readScore(cells[score]);
    if (value === null || value > maxScore) problems.push({ row, text: `${number}: ${cells[score]}`, reason: "score" });
    else if (marks.has(learnerId)) problems.push({ row, text: number, reason: "repeated" });
    else marks.set(learnerId, value);
  }
  return {
    marks: [...marks].map(([learnerId, value]) => ({ learnerId, score: value })),
    problems,
  };
}
