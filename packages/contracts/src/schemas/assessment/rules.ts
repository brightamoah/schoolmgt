import type { ComponentKind, GradeBand, GradingPreset, MarkFlag } from "./grading";

// ---------------------------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------------------------

type PresetKey = Exclude<GradingPreset, "custom">;

function band(min: number, max: number, grade: string, remark: string, gradePoint: number | null, pass = true): GradeBand {
  return {
    min_score: min,
    max_score: max,
    grade,
    grade_point: gradePoint,
    remark,
    is_pass: pass,
  };
}

/**
 * Grading schemes a school can start from. Bands run highest first; the remark is the school's
 * own wording and can be changed after the scheme is created.
 */
export const GRADING_PRESETS: Record<PresetKey, { name: string; bands: GradeBand[] }> = {
  /** WAEC WASSCE grades used by Ghanaian senior high schools; the grade value is the aggregate unit. */
  ghana_wassce: {
    name: "WASSCE (A1–F9)",
    bands: [
      band(75, 100, "A1", "Excellent", 1),
      band(70, 74, "B2", "Very good", 2),
      band(65, 69, "B3", "Good", 3),
      band(60, 64, "C4", "Credit", 4),
      band(55, 59, "C5", "Credit", 5),
      band(50, 54, "C6", "Credit", 6),
      band(45, 49, "D7", "Pass", 7),
      band(40, 44, "E8", "Pass", 8),
      band(0, 39, "F9", "Fail", 9, false),
    ],
  },
  /** BECE grades 1–9 for junior high schools. */
  ghana_bece: {
    name: "BECE (1–9)",
    bands: [
      band(80, 100, "1", "Highest", 1),
      band(70, 79, "2", "Higher", 2),
      band(65, 69, "3", "High", 3),
      band(60, 64, "4", "High average", 4),
      band(55, 59, "5", "Average", 5),
      band(50, 54, "6", "Low average", 6),
      band(45, 49, "7", "Low", 7),
      band(40, 44, "8", "Lower", 8),
      band(0, 39, "9", "Lowest", 9, false),
    ],
  },
  /** Standards-based curriculum proficiency levels for KG and primary. */
  ghana_standards: {
    name: "Standards-based (HP–E)",
    bands: [
      band(80, 100, "HP", "Highly proficient", null),
      band(68, 79, "P", "Proficient", null),
      band(54, 67, "AP", "Approaching proficiency", null),
      band(40, 53, "D", "Developing", null),
      band(0, 39, "E", "Emerging", null, false),
    ],
  },
  letter: {
    name: "Letter grades (A–F)",
    bands: [
      band(80, 100, "A", "Excellent", null),
      band(70, 79, "B", "Very good", null),
      band(60, 69, "C", "Good", null),
      band(50, 59, "D", "Satisfactory", null),
      band(40, 49, "E", "Weak pass", null),
      band(0, 39, "F", "Fail", null, false),
    ],
  },
  /** A 4.0 grade-point scale as used by many universities and international schools. */
  gpa_4: {
    name: "GPA 4.0",
    bands: [
      band(80, 100, "A", "Excellent", 4),
      band(75, 79, "B+", "Very good", 3.5),
      band(70, 74, "B", "Good", 3),
      band(65, 69, "C+", "Fairly good", 2.5),
      band(60, 64, "C", "Average", 2),
      band(55, 59, "D+", "Below average", 1.5),
      band(50, 54, "D", "Marginal pass", 1),
      band(0, 49, "F", "Fail", 0, false),
    ],
  },
};

export const GRADING_PRESET_KEYS = Object.keys(GRADING_PRESETS) as PresetKey[];

// ---------------------------------------------------------------------------------------------
// Bands
// ---------------------------------------------------------------------------------------------

export type BandProblemCode
  = | "min_above_max"
    | "not_from_zero"
    | "not_to_hundred"
    | "gap"
    | "overlap"
    | "duplicate_grade";

/** `index` points at the band (in the order given) where the problem shows. */
export type BandProblem = { code: BandProblemCode; index: number };

/**
 * Largest step allowed between one band's maximum and the next band's minimum. Whole-number bands
 * (0–39, 40–44) step by 1; decimal bands (0–39.99, 40–44.99) by 0.01. Anything wider is a gap.
 */
const MAX_STEP = 1;
const EPSILON = 1e-9;

/** Checks a scheme's bands: each in order, no gaps or overlaps, and together covering 0–100. */
export function bandProblems(bands: readonly Pick<GradeBand, "min_score" | "max_score" | "grade">[]): BandProblem[] {
  const problems: BandProblem[] = [];
  const indexed = bands.map((item, index) => ({ ...item, index }));

  for (const item of indexed) {
    if (item.min_score > item.max_score) problems.push({ code: "min_above_max", index: item.index });
  }

  const seen = new Map<string, number>();
  for (const item of indexed) {
    const key = item.grade.trim().toLowerCase();
    if (seen.has(key)) problems.push({ code: "duplicate_grade", index: item.index });
    else seen.set(key, item.index);
  }

  const ascending = [...indexed].sort((a, b) => a.min_score - b.min_score || a.max_score - b.max_score);
  const lowest = ascending[0];
  const highest = ascending.reduce<typeof lowest>((top, item) =>
    !top || item.max_score > top.max_score
      ? item
      : top, undefined);
  if (lowest && lowest.min_score > EPSILON) problems.push({ code: "not_from_zero", index: lowest.index });
  if (highest && highest.max_score < 100 - EPSILON) problems.push({ code: "not_to_hundred", index: highest.index });

  for (let position = 1; position < ascending.length; position++) {
    const previous = ascending[position - 1]!;
    const current = ascending[position]!;
    const step = current.min_score - previous.max_score;
    if (step <= EPSILON) problems.push({ code: "overlap", index: current.index });
    else if (step > MAX_STEP + EPSILON) problems.push({ code: "gap", index: current.index });
  }

  return problems;
}

/** Bands highest first, the order they are stored and shown in. */
export function sortBands<T extends Pick<GradeBand, "min_score">>(bands: readonly T[]): T[] {
  return [...bands].sort((a, b) => b.min_score - a.min_score);
}

/**
 * The band a percentage falls in: the highest band whose minimum it reaches. A score between two
 * whole-number bands (74.6 with B2 70–74 and A1 75–100) stays in the lower band — it has not reached
 * the next minimum. `null` for no bands or a score outside 0–100.
 */
export function findBand<T extends Pick<GradeBand, "min_score" | "max_score">>(
  bands: readonly T[],
  score: number,
): T | null {
  if (!Number.isFinite(score) || score < 0 || score > 100 + EPSILON) return null;
  return sortBands(bands).find(item => score + EPSILON >= item.min_score) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Marks
// ---------------------------------------------------------------------------------------------

/** Flags that count as zero out of the assessment's maximum. */
export const ZERO_MARK_FLAGS: readonly MarkFlag[] = ["absent", "incomplete"];
/** Flags that leave the assessment out of the learner's average. */
export const EXCLUDED_MARK_FLAGS: readonly MarkFlag[] = ["exempt"];

export type MarkProblem = "score_and_flag" | "empty" | "above_max" | "negative";

/** A mark is either a score from 0 to the maximum or a flag, never both. */
export function markProblem(score: number | null, flag: MarkFlag | null, maxScore: number): MarkProblem | null {
  if (score !== null && flag !== null) return "score_and_flag";
  if (score === null && flag === null) return "empty";
  if (score !== null && score < 0) return "negative";
  if (score !== null && score > maxScore + EPSILON) return "above_max";
  return null;
}

export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

// ---------------------------------------------------------------------------------------------
// Term results
// ---------------------------------------------------------------------------------------------

export type RuleComponent = { id: string; name: string; kind: ComponentKind; weight: number };
export type RuleAssessment = { id: string; course_id: string; component_id: string; max_score: number };
export type RuleMark = { assessment_id: string; learner_id: string; score: number | null; flag: MarkFlag | null };
export type RuleBand = Pick<GradeBand, "min_score" | "max_score" | "grade" | "grade_point" | "remark" | "is_pass">;

export type ComponentScore = {
  component_id: string;
  name: string;
  kind: ComponentKind;
  weight: number;
  /** The learner's percentage in this component, `null` without any counted mark. */
  percent: number | null;
  /** The percentage scaled to the weight: 80% of a 30% class score is 24. */
  score: number | null;
};

export type SubjectOutcome = {
  components: ComponentScore[];
  /** Out of 100. Missing components are left out and the rest scaled up (see `complete`). */
  total: number | null;
  /** Every component has at least one counted mark. */
  complete: boolean;
  grade: string | null;
  grade_point: number | null;
  remark: string | null;
  is_pass: boolean | null;
};

/**
 * A learner's percentage over the assessments of one component: total marks over total possible
 * marks, so a 50-mark test weighs more than a 10-mark quiz. Absent and incomplete count as zero;
 * exempt and not-yet-marked assessments are left out.
 */
export function componentPercent(
  assessments: readonly RuleAssessment[],
  marks: ReadonlyMap<string, RuleMark>,
): number | null {
  let earned = 0;
  let possible = 0;
  for (const assessment of assessments) {
    const mark = marks.get(assessment.id);
    if (!mark) continue;
    if (mark.score !== null) {
      earned += Math.min(mark.score, assessment.max_score);
      possible += assessment.max_score;
    }
    else if (mark.flag && ZERO_MARK_FLAGS.includes(mark.flag)) {
      possible += assessment.max_score;
    }
  }
  return possible === 0
    ? null
    : roundTo((earned / possible) * 100, 2);
}

/** Component scores, weighted total out of 100 and grade of one learner in one subject. */
export function subjectOutcome(
  components: readonly RuleComponent[],
  assessments: readonly RuleAssessment[],
  marks: ReadonlyMap<string, RuleMark>,
  bands: readonly RuleBand[] | null,
): SubjectOutcome {
  const scores: ComponentScore[] = components.map((component) => {
    const percent = componentPercent(assessments.filter(item => item.component_id === component.id), marks);
    return {
      component_id: component.id,
      name: component.name,
      kind: component.kind,
      weight: component.weight,
      percent,
      score: percent === null
        ? null
        : roundTo((percent * component.weight) / 100, 2),
    };
  });

  const counted = scores.filter(item => item.score !== null);
  const countedWeight = counted.reduce((sum, item) => sum + item.weight, 0);
  const total = countedWeight === 0
    ? null
    : roundTo((counted.reduce((sum, item) => sum + item.score!, 0) * 100) / countedWeight, 1);
  const found = total === null || !bands
    ? null
    : findBand(bands, total);

  return {
    components: scores,
    total,
    complete: components.length > 0 && counted.length === components.length,
    grade: found?.grade ?? null,
    grade_point: found?.grade_point ?? null,
    remark: found?.remark ?? null,
    is_pass: found?.is_pass ?? null,
  };
}

/**
 * Competition ranking, highest value first: equal values share a position and the next position
 * skips ("1st, 1st, 3rd"). Entries without a value get no position.
 */
export function rankWithTies(entries: readonly { key: string; value: number | null }[]): Map<string, number | null> {
  const ranked = entries
    .filter((entry): entry is { key: string; value: number } => entry.value !== null)
    .sort((a, b) => b.value - a.value);
  const positions = new Map<string, number | null>(entries.map(entry => [entry.key, null]));
  ranked.forEach((entry, index) => {
    const previous = ranked[index - 1];
    const position = previous && Math.abs(previous.value - entry.value) < EPSILON
      ? positions.get(previous.key)!
      : index + 1;
    positions.set(entry.key, position);
  });
  return positions;
}

export type LearnerSubject = SubjectOutcome & { course_id: string; position: number | null };

export type LearnerOutcome = {
  learner_id: string;
  subjects: LearnerSubject[];
  /** Sum of subject totals. */
  total: number | null;
  /** Mean of subject totals. */
  average: number | null;
  position: number | null;
};

export type SubjectStats = {
  course_id: string;
  average: number | null;
  highest: number | null;
  lowest: number | null;
  /** Learners with a total in the subject. */
  graded: number;
};

export type ClassOutcome = {
  learners: LearnerOutcome[];
  subjects: SubjectStats[];
};

/**
 * Adds positions (when shown), overall totals and subject statistics to learners' subject results.
 * Used for live results and for results read back from a published snapshot.
 */
export function finaliseClassResults(
  rows: readonly { learner_id: string; subjects: (SubjectOutcome & { course_id: string; position?: number | null })[] }[],
  courseIds: readonly string[],
  showPositions: boolean,
): ClassOutcome {
  const subjectPositions = new Map<string, Map<string, number | null>>();
  const subjects: SubjectStats[] = courseIds.map((courseId) => {
    const totals = rows.flatMap((row) => {
      const subject = row.subjects.find(item => item.course_id === courseId);
      return subject?.total === null || subject?.total === undefined
        ? []
        : [
            { key: row.learner_id, value: subject.total },
          ];
    });
    subjectPositions.set(courseId, rankWithTies(totals));
    const values = totals.map(item => item.value);
    return {
      course_id: courseId,
      average: values.length === 0
        ? null
        : roundTo(values.reduce((sum, value) => sum + value, 0) / values.length, 1),
      highest: values.length === 0
        ? null
        : Math.max(...values),
      lowest: values.length === 0
        ? null
        : Math.min(...values),
      graded: values.length,
    };
  });

  const learners = rows.map((row) => {
    const totals = row.subjects.flatMap(subject => subject.total === null
      ? []
      : [subject.total]);
    const total = totals.length === 0
      ? null
      : roundTo(totals.reduce((sum, value) => sum + value, 0), 1);
    return {
      learner_id: row.learner_id,
      subjects: row.subjects.map(subject => ({
        ...subject,
        position: showPositions
          ? subjectPositions.get(subject.course_id)?.get(row.learner_id) ?? null
          : null,
      })),
      total,
      average: total === null
        ? null
        : roundTo(total / totals.length, 1),
      position: null as number | null,
    };
  });

  if (showPositions) {
    const overall = rankWithTies(learners.map(learner => ({ key: learner.learner_id, value: learner.average })));
    for (const learner of learners) learner.position = overall.get(learner.learner_id) ?? null;
  }

  return { learners, subjects };
}

export type ClassResultsInput = {
  components: readonly RuleComponent[];
  /** Subjects in display order. */
  courseIds: readonly string[];
  assessments: readonly RuleAssessment[];
  marks: readonly RuleMark[];
  /** Learners in display order. */
  learnerIds: readonly string[];
  bands: readonly RuleBand[] | null;
  showPositions: boolean;
};

/**
 * Term results of a class from its marks. A learner gets a subject row only when they have at
 * least one mark in it, so electives they do not take stay off their report.
 */
export function buildClassResults(input: ClassResultsInput): ClassOutcome {
  const marksByLearner = new Map<string, Map<string, RuleMark>>();
  for (const mark of input.marks) {
    const own = marksByLearner.get(mark.learner_id) ?? new Map<string, RuleMark>();
    own.set(mark.assessment_id, mark);
    marksByLearner.set(mark.learner_id, own);
  }

  const assessmentsByCourse = new Map<string, RuleAssessment[]>();
  for (const assessment of input.assessments) {
    const list = assessmentsByCourse.get(assessment.course_id) ?? [];
    list.push(assessment);
    assessmentsByCourse.set(assessment.course_id, list);
  }

  const rows = input.learnerIds.map((learnerId) => {
    const marks = marksByLearner.get(learnerId) ?? new Map<string, RuleMark>();
    const subjects = input.courseIds.flatMap((courseId) => {
      const assessments = assessmentsByCourse.get(courseId) ?? [];
      if (!assessments.some(assessment => marks.has(assessment.id))) return [];
      return [
        {
          course_id: courseId,
          ...subjectOutcome(input.components, assessments, marks, input.bands),
        },
      ];
    });
    return { learner_id: learnerId, subjects };
  });

  return finaliseClassResults(rows, input.courseIds, input.showPositions);
}

export type ReportCardSubjectOutcome = LearnerSubject & {
  class_average: number | null;
  highest: number | null;
  lowest: number | null;
};

export type ReportCardOutcome = {
  subjects: ReportCardSubjectOutcome[];
  total: number | null;
  average: number | null;
  position: number | null;
  /** Learners in the class with results, for "position 3 of 41". */
  class_size: number;
  /** Subjects with a passing grade. */
  passed: number;
};

/** One learner's part of the class results, with the class figures each subject is read against. */
export function assembleReportCard(results: ClassOutcome, learnerId: string): ReportCardOutcome | null {
  const learner = results.learners.find(item => item.learner_id === learnerId);
  if (!learner) return null;
  const stats = new Map(results.subjects.map(subject => [subject.course_id, subject]));
  return {
    subjects: learner.subjects.map(subject => ({
      ...subject,
      class_average: stats.get(subject.course_id)?.average ?? null,
      highest: stats.get(subject.course_id)?.highest ?? null,
      lowest: stats.get(subject.course_id)?.lowest ?? null,
    })),
    total: learner.total,
    average: learner.average,
    position: learner.position,
    class_size: results.learners.filter(item => item.average !== null).length,
    passed: learner.subjects.filter(subject => subject.is_pass === true).length,
  };
}
