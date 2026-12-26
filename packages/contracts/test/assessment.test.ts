import type { GradeBand, RuleAssessment, RuleComponent, RuleMark } from "../src/index";
import { describe, expect, it } from "vitest";
import {
  assembleReportCard,
  bandProblems,
  buildClassResults,
  componentPercent,
  createGradingSchemeRequestSchema,
  defaultPermissionsForRole,
  findBand,
  GRADING_PRESET_KEYS,
  GRADING_PRESETS,
  hasPermission,
  markInputEntrySchema,
  markProblem,
  rankWithTies,
  saveComponentsRequestSchema,
  subjectOutcome,
} from "../src/index";

const SCHOOL = "0192f4c1-7a2e-7c3b-9f10-2d6a8e4b1c55";
const LEARNER = "0192f4c1-7a2e-7c3b-9f10-2d6a8e4b1c56";

const wassce = GRADING_PRESETS.ghana_wassce.bands;
const bece = GRADING_PRESETS.ghana_bece.bands;
const standards = GRADING_PRESETS.ghana_standards.bands;

function gradeOf(bands: readonly GradeBand[], score: number): string | undefined {
  return findBand(bands, score)?.grade;
}

describe("grading presets", () => {
  it("are all valid: ordered, no gaps or overlaps, covering 0–100", () => {
    for (const key of GRADING_PRESET_KEYS) {
      expect(bandProblems(GRADING_PRESETS[key].bands), key).toEqual([]);
    }
  });

  it("grades WASSCE A1–F9 at the WAEC cut-offs", () => {
    expect(gradeOf(wassce, 100)).toBe("A1");
    expect(gradeOf(wassce, 75)).toBe("A1");
    expect(gradeOf(wassce, 74)).toBe("B2");
    expect(gradeOf(wassce, 69)).toBe("B3");
    expect(gradeOf(wassce, 60)).toBe("C4");
    expect(gradeOf(wassce, 55)).toBe("C5");
    expect(gradeOf(wassce, 50)).toBe("C6");
    expect(gradeOf(wassce, 45)).toBe("D7");
    expect(gradeOf(wassce, 40)).toBe("E8");
    expect(gradeOf(wassce, 39)).toBe("F9");
    expect(gradeOf(wassce, 0)).toBe("F9");
    expect(findBand(wassce, 39)?.is_pass).toBe(false);
    expect(findBand(wassce, 40)?.is_pass).toBe(true);
    expect(findBand(wassce, 80)?.remark).toBe("Excellent");
  });

  it("grades BECE 1–9 with 80/70/65/60/55/50/45/40 cut-offs", () => {
    const cases: [number, string][] = [
      [80, "1"],
      [79, "2"],
      [70, "2"],
      [65, "3"],
      [60, "4"],
      [55, "5"],
      [50, "6"],
      [45, "7"],
      [40, "8"],
      [39, "9"],
    ];
    for (const [score, grade] of cases) expect(gradeOf(bece, score), String(score)).toBe(grade);
    expect(findBand(bece, 85)?.grade_point).toBe(1);
  });

  it("grades standards-based KG and primary levels HP–E", () => {
    expect(gradeOf(standards, 80)).toBe("HP");
    expect(gradeOf(standards, 79)).toBe("P");
    expect(gradeOf(standards, 68)).toBe("P");
    expect(gradeOf(standards, 67)).toBe("AP");
    expect(gradeOf(standards, 54)).toBe("AP");
    expect(gradeOf(standards, 53)).toBe("D");
    expect(gradeOf(standards, 40)).toBe("D");
    expect(gradeOf(standards, 39)).toBe("E");
  });

  it("grades letters and a 4.0 scale", () => {
    expect(gradeOf(GRADING_PRESETS.letter.bands, 72)).toBe("B");
    expect(findBand(GRADING_PRESETS.gpa_4.bands, 77)?.grade_point).toBe(3.5);
    expect(findBand(GRADING_PRESETS.gpa_4.bands, 49)?.is_pass).toBe(false);
  });
});

describe("band lookup", () => {
  it("keeps a score between whole-number bands in the lower band", () => {
    expect(gradeOf(wassce, 74.6)).toBe("B2");
    expect(gradeOf(wassce, 39.9)).toBe("F9");
  });

  it("finds nothing outside 0–100 or without bands", () => {
    expect(findBand(wassce, -1)).toBeNull();
    expect(findBand(wassce, 101)).toBeNull();
    expect(findBand([], 50)).toBeNull();
  });
});

describe("band validation", () => {
  const ok = [
    { min_score: 50, max_score: 100, grade: "P" },
    { min_score: 0, max_score: 49, grade: "F" },
  ];

  it("accepts whole-number and decimal steps in any order", () => {
    expect(bandProblems(ok)).toEqual([]);
    expect(bandProblems([
      { min_score: 0, max_score: 49.99, grade: "F" },
      { min_score: 50, max_score: 100, grade: "P" },
    ])).toEqual([]);
  });

  it("finds gaps, overlaps and missing ends", () => {
    expect(bandProblems([
      { min_score: 0, max_score: 39, grade: "F" },
      { min_score: 41, max_score: 100, grade: "P" },
    ]).map(problem => problem.code)).toEqual(["gap"]);
    expect(bandProblems([
      { min_score: 0, max_score: 50, grade: "F" },
      { min_score: 50, max_score: 100, grade: "P" },
    ]).map(problem => problem.code)).toEqual(["overlap"]);
    expect(bandProblems([
      { min_score: 10, max_score: 49, grade: "F" },
      { min_score: 50, max_score: 90, grade: "P" },
    ]).map(problem => problem.code)).toEqual(["not_from_zero", "not_to_hundred"]);
  });

  it("finds reversed ranges and repeated grades", () => {
    const codes = bandProblems([
      { min_score: 0, max_score: 49, grade: "F" },
      { min_score: 100, max_score: 50, grade: "f" },
    ]).map(problem => problem.code);
    expect(codes).toContain("min_above_max");
    expect(codes).toContain("duplicate_grade");
  });

  it("validates scheme requests and weights", () => {
    expect(createGradingSchemeRequestSchema.safeParse({
      institution_id: SCHOOL,
      name: "WASSCE",
      preset: "ghana_wassce",
      bands: wassce,
    }).success).toBe(true);
    expect(saveComponentsRequestSchema.safeParse({
      institution_id: SCHOOL,
      components: [
        { name: "Class score", kind: "class_work", weight: 30 },
        { name: "Exam", kind: "exam", weight: 70 },
      ],
    }).success).toBe(true);
    expect(saveComponentsRequestSchema.safeParse({
      institution_id: SCHOOL,
      components: [
        { name: "Class score", kind: "class_work", weight: 40 },
        { name: "Exam", kind: "exam", weight: 70 },
      ],
    }).success).toBe(false);
    expect(saveComponentsRequestSchema.safeParse({ institution_id: SCHOOL, level_id: LEARNER, components: [] }).success).toBe(true);
  });
});

describe("marks", () => {
  it("is a score within the maximum or a flag, never both", () => {
    expect(markProblem(18, null, 20)).toBeNull();
    expect(markProblem(null, "absent", 20)).toBeNull();
    expect(markProblem(21, null, 20)).toBe("above_max");
    expect(markProblem(5, "exempt", 20)).toBe("score_and_flag");
    expect(markProblem(null, null, 20)).toBe("empty");
    expect(markInputEntrySchema.safeParse({ learner_id: LEARNER, score: 4, flag: "absent" }).success).toBe(false);
    expect(markInputEntrySchema.parse({ learner_id: LEARNER, score: 4 })).toMatchObject({ flag: null, comment: null });
  });
});

const classScore: RuleComponent = {
  id: "c-class",
  name: "Class score",
  kind: "class_work",
  weight: 30,
};
const exam: RuleComponent = {
  id: "c-exam",
  name: "Exam",
  kind: "exam",
  weight: 70,
};
const components = [classScore, exam];

const test1: RuleAssessment = {
  id: "a1",
  course_id: "maths",
  component_id: "c-class",
  max_score: 20,
};
const test2: RuleAssessment = {
  id: "a2",
  course_id: "maths",
  component_id: "c-class",
  max_score: 30,
};
const examPaper: RuleAssessment = {
  id: "a3",
  course_id: "maths",
  component_id: "c-exam",
  max_score: 100,
};
const english: RuleAssessment = {
  id: "a4",
  course_id: "english",
  component_id: "c-exam",
  max_score: 100,
};

function marksOf(...entries: RuleMark[]): Map<string, RuleMark> {
  return new Map(entries.map(entry => [entry.assessment_id, entry]));
}

function mark(assessment: string, learner: string, score: number | null, flag: RuleMark["flag"] = null): RuleMark {
  return {
    assessment_id: assessment,
    learner_id: learner,
    score,
    flag,
  };
}

describe("weighted totals", () => {
  it("adds total marks over possible marks within a component", () => {
    expect(componentPercent([test1, test2], marksOf(mark("a1", "x", 10), mark("a2", "x", 30)))).toBe(80);
  });

  it("counts absent and incomplete as zero, leaves exempt and unmarked out", () => {
    expect(componentPercent([test1, test2], marksOf(mark("a1", "x", 20), mark("a2", "x", null, "absent")))).toBe(40);
    expect(componentPercent([test1, test2], marksOf(mark("a1", "x", 20), mark("a2", "x", null, "incomplete")))).toBe(40);
    expect(componentPercent([test1, test2], marksOf(mark("a1", "x", 20), mark("a2", "x", null, "exempt")))).toBe(100);
    expect(componentPercent([test1, test2], marksOf(mark("a1", "x", 15)))).toBe(75);
    expect(componentPercent([test1], marksOf(mark("a1", "x", null, "exempt")))).toBeNull();
  });

  it("scales each component to its weight (30/70) and grades the total", () => {
    const outcome = subjectOutcome(
      components,
      [test1, test2, examPaper],
      marksOf(mark("a1", "x", 16), mark("a2", "x", 24), mark("a3", "x", 70)),
      wassce,
    );
    expect(outcome.components.map(item => item.score)).toEqual([24, 49]);
    expect(outcome.total).toBe(73);
    expect(outcome.complete).toBe(true);
    expect(outcome).toMatchObject({
      grade: "B2",
      remark: "Very good",
      is_pass: true,
      grade_point: 2,
    });
  });

  it("scales up the components that have marks when one is still missing", () => {
    const outcome = subjectOutcome(components, [test1, examPaper], marksOf(mark("a1", "x", 18)), wassce);
    expect(outcome.total).toBe(90);
    expect(outcome.complete).toBe(false);
    expect(outcome.components[1]).toMatchObject({ percent: null, score: null });
  });

  it("has no total or grade without counted marks, and no grade without a scheme", () => {
    expect(subjectOutcome(components, [test1], new Map(), wassce)).toMatchObject({ total: null, grade: null });
    expect(subjectOutcome(components, [examPaper], marksOf(mark("a3", "x", 50)), null)).toMatchObject({ total: 50, grade: null });
  });
});

describe("positions", () => {
  it("shares positions on ties and skips the next ones", () => {
    const positions = rankWithTies([
      { key: "a", value: 80 },
      { key: "b", value: 92 },
      { key: "c", value: 80 },
      { key: "d", value: 70 },
      { key: "e", value: null },
    ]);
    expect(Object.fromEntries(positions)).toEqual({ a: 2, b: 1, c: 2, d: 4, e: null });
  });

  it("gives 1st, 1st, 3rd", () => {
    const positions = rankWithTies([
      { key: "a", value: 90 },
      { key: "b", value: 90 },
      { key: "c", value: 60 },
    ]);
    expect([
      ...positions.values(),
    ]).toEqual([1, 1, 3]);
  });
});

describe("class results and report card", () => {
  const assessments = [test1, examPaper, english];
  const marks = [
    mark("a1", "ama", 20),
    mark("a3", "ama", 80),
    mark("a4", "ama", 60),
    mark("a1", "kofi", 10),
    mark("a3", "kofi", 90),
    mark("a1", "yaw", 20),
    mark("a3", "yaw", 80),
    mark("a4", "yaw", 50),
  ];

  const input = {
    components,
    courseIds: ["maths", "english"],
    assessments,
    marks,
    learnerIds: ["ama", "kofi", "yaw", "esi"],
    bands: wassce,
    showPositions: true,
  };

  it("builds subject totals, class statistics and positions with ties", () => {
    const results = buildClassResults(input);
    const ama = results.learners.find(item => item.learner_id === "ama")!;
    expect(ama.subjects.map(subject => [
      subject.course_id,
      subject.total,
      subject.grade,
      subject.position,
    ])).toEqual([
      ["maths", 86, "A1", 1],
      ["english", 60, "C4", 1],
    ]);
    const kofi = results.learners.find(item => item.learner_id === "kofi")!;
    expect(kofi.subjects.map(subject => subject.course_id)).toEqual(["maths"]);
    expect(kofi.subjects[0]).toMatchObject({ total: 78, position: 3 });
    expect(results.learners.find(item => item.learner_id === "esi")).toMatchObject({ subjects: [], average: null, position: null });

    expect(results.subjects[0]).toEqual({
      course_id: "maths",
      average: 83.3,
      highest: 86,
      lowest: 78,
      graded: 3,
    });
    expect(results.subjects[1]).toMatchObject({
      average: 55,
      highest: 60,
      lowest: 50,
      graded: 2,
    });

    expect(ama).toMatchObject({ total: 146, average: 73, position: 2 });
    expect(kofi).toMatchObject({ average: 78, position: 1 });
  });

  it("leaves positions out when the school does not show them", () => {
    const results = buildClassResults({ ...input, showPositions: false });
    expect(results.learners.every(learner => learner.position === null)).toBe(true);
    expect(results.learners.flatMap(learner => learner.subjects).every(subject => subject.position === null)).toBe(true);
  });

  it("assembles one learner's report card against the class", () => {
    const card = assembleReportCard(buildClassResults(input), "yaw")!;
    expect(card.subjects.map(subject => [
      subject.course_id,
      subject.total,
      subject.class_average,
      subject.highest,
    ])).toEqual([
      ["maths", 86, 83.3, 86],
      ["english", 50, 55, 60],
    ]);
    expect(card).toMatchObject({
      total: 136,
      average: 68,
      position: 3,
      class_size: 3,
      passed: 2,
    });
    expect(card.subjects[0]?.position).toBe(1);
    expect(assembleReportCard(buildClassResults(input), "nobody")).toBeNull();
  });
});

describe("assessment permissions", () => {
  it("lets teachers enter, leads manage and auditors read", () => {
    const matrix = {
      tenant_admin: [true, true, true],
      institution_admin: [true, true, true],
      principal: [true, true, true],
      registrar: [true, true, true],
      teacher: [true, false, false],
      teaching_assistant: [true, false, false],
      counselor: [false, true, false],
      auditor: [false, true, false],
      hostel_warden: [false, false, false],
      finance_officer: [false, false, false],
      guardian: [false, false, false],
      learner: [false, false, false],
    } as const;
    for (const [role, [enter, view, manage]] of Object.entries(matrix)) {
      const typed = role as keyof typeof matrix;
      expect(hasPermission(defaultPermissionsForRole(typed), "assessment.enter"), `${role} enter`).toBe(enter);
      expect(hasPermission(defaultPermissionsForRole(typed), "assessment.view"), `${role} view`).toBe(view);
      expect(hasPermission(defaultPermissionsForRole(typed), "assessment.manage"), `${role} manage`).toBe(manage);
    }
  });
});
