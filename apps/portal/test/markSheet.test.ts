import { describe, expect, it } from "vitest";
import { readMarks, readScore } from "../app/utils/markSheet";

const learners = [
  { learner_id: "ama", admission_number: "ALC-001" },
  { learner_id: "kofi", admission_number: "ALC-002" },
  { learner_id: "esi", admission_number: "ALC-003" },
];

describe("readMarks", () => {
  it("finds the learners below a title and headings, whatever the columns", () => {
    const rows = [
      ["Basic 4 Gold"],
      ["No.", "Name", "Admission no.", "Mark"],
      ["1", "Ama", "alc-001", "18"],
      ["2", "Kofi", "ALC-002", "12,5"],
    ];
    expect(readMarks(rows, learners, 20)).toEqual({
      marks: [
        { learnerId: "ama", score: 18 },
        { learnerId: "kofi", score: 12.5 },
      ],
      problems: [],
    });
  });

  it("explains what it leaves out, and never reads an empty cell as zero", () => {
    const rows = [
      ["ALC-001", "25"],
      ["ALC-002", ""],
      ["ALC-003", "9"],
      ["ALC-003", "8"],
      ["ALC-999", "7"],
    ];
    expect(readMarks(rows, learners, 20)).toEqual({
      marks: [
        { learnerId: "esi", score: 9 },
      ],
      problems: [
        { row: 1, text: "ALC-001: 25", reason: "score" },
        { row: 4, text: "ALC-003", reason: "repeated" },
        { row: 5, text: "ALC-999", reason: "unknown" },
      ],
    });
  });

  it("answers null when no learner or no mark is there", () => {
    expect(readMarks([
      ["Ama", "18"],
    ], learners, 20)).toBeNull();
    expect(readMarks([
      ["ALC-001", "Ama"],
    ], learners, 20)).toBeNull();
  });

  it("accepts plain numbers only", () => {
    expect([
      readScore("7"),
      readScore("7.5"),
      readScore("-1"),
      readScore("1e3"),
      readScore("ab"),
    ]).toEqual([7, 7.5, null, null, null]);
  });
});
