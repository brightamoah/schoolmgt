/** Average width of a character, and the height of a line, at the 10–11 px the charts use. */
const CHARACTER = 6.2;
const LINE = 12;
const GAP = 8;
/** What the values beside the chart usually take. */
const VALUE_AXIS = 56;
/** Longer names end in "…" under the chart; the tooltip has the whole name. */
const LONGEST = 16;

export interface ChartLabelPlan {
  /** Degrees; 0 is straight. */
  rotate: number;
  /** One label for every so many bars. 1 unless the bars are narrower than a line of text. */
  every: number;
}

export function shortChartLabel(label: string): string {
  const letters = [
    ...label.replaceAll("\u200B", ""),
  ];
  return letters.length > LONGEST
    ? `${letters.slice(0, LONGEST - 1).join("").trimEnd()}…`
    : letters.join("");
}

/**
 * Two bars may have the same name, such as two learners called Ama Mensah. The chart library adds them together or fails,
 * so repeats get characters nobody sees.
 */
export function distinctChartNames(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const before = seen.get(name) ?? 0;
    seen.set(name, before + 1);
    return name + "\u200B".repeat(before);
  });
}

/** Slants the names under a bar chart only as far as needed for every bar to keep its name. */
export function planChartLabels(labels: readonly string[], width: number): ChartLabelPlan {
  if (labels.length < 2) return { rotate: 0, every: 1 };
  const step = Math.max(1, (width - VALUE_AXIS) / labels.length);
  const longest = Math.max(...labels.map(label => [
    ...shortChartLabel(label),
  ].length)) * CHARACTER;
  if (longest + GAP <= step) return { rotate: 0, every: 1 };

  // Slanted lines of text are this far apart.
  const apart = (degrees: number) => step * Math.sin(degrees * Math.PI / 180);
  const angle = [40, 60, 90].find(degrees => apart(degrees) >= LINE) ?? 90;
  return {
    rotate: -angle,
    every: Math.max(1, Math.ceil(LINE / apart(angle))),
  };
}
