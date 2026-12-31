import type { AssessmentPack, MarkSheet } from "@athena/contracts";
import type { MarksChange, ScoreMark } from "../../app/lib/device/marksChange";
import type { SendFailure } from "../../app/lib/device/queue";
import { describe, expect, it } from "vitest";
import { createAnswers, isKept } from "../../app/lib/device/answers";
import { createPageLocks } from "../../app/lib/device/locks";
import { createMarksKind, mergeMarks, scoresOf, withMarksChange } from "../../app/lib/device/marksChange";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { createChangeQueue } from "../../app/lib/device/queue";
import { resolveSheet } from "../../app/lib/device/sheetChange";
import { openSignedIn } from "../../app/lib/device/vault";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const [ADWOA, BABA] = [
  id(1),
  id(2),
];
const SHEET = id(60);
const SCHOOL = id(51);
const score = (value: number | null, comment: string | null = null): ScoreMark => ({ score: value, flag: null, comment });

function newSheet(marks: Record<string, ScoreMark> = {}): MarkSheet {
  return {
    assessment: {
      id: SHEET,
      institution_id: SCHOOL,
      class_group_id: id(50),
      class_name: "Basic 4 Gold",
      course_id: id(52),
      course_name: "Mathematics",
      course_code: "MATH",
      academic_period_id: id(53),
      period_name: "Term 1",
      component_id: id(54),
      component_name: "Class work",
      component_kind: "class_work",
      component_weight: 30,
      title: "Exercise 1",
      max_score: 20,
      held_on: null,
      status: "draft",
      marked: 0,
      roster: 2,
      average_percent: null,
      published_at: null,
      updated_at: "2027-01-11T08:00:00Z",
    } as MarkSheet["assessment"],
    version: 1,
    editable: true,
    locked_reason: null,
    requires_reason: false,
    learners: [ADWOA, BABA].map((learnerId, index) => ({
      learner_id: learnerId,
      admission_number: String(index),
      first_name: ["Adwoa", "Baba"][index]!,
      middle_name: null,
      last_name: "Mensah",
      preferred_name: null,
      sex: null,
      learner_status: "active",
      ...score(null),
      ...marks[learnerId],
    })),
    corrections: [],
  };
}

function changeOf(sheet: MarkSheet, marks: Record<string, ScoreMark>, more: Partial<MarksChange> = {}): MarksChange {
  return {
    institution_id: SCHOOL,
    assessment_id: SHEET,
    title: "Exercise 1",
    class_name: "Basic 4 Gold",
    course_name: "Mathematics",
    version: sheet.version,
    base: scoresOf(sheet),
    submit: false,
    correction_reason: null,
    marks: {
      ...scoresOf(sheet),
      ...marks,
    },
    ...more,
  };
}

/** Academic-service in memory: versions, published sheets and each change once. */
async function school() {
  let sheet = newSheet();
  const state = { online: true, loseAnswers: false, saves: 0 };
  const applied = new Set<string>();
  type Body = {
    version: number;
    publish: boolean;
    correction_reason: string | null;
    change: { id: string };
    marks: ({ learner_id: string } & ScoreMark)[];
  };
  const refuse = (code: string) => {
    throw Object.assign(new Error(code), { code });
  };
  const network = () => {
    if (!state.online) throw new TypeError("Failed to fetch");
  };
  const store = createMemoryStore();
  const vault = (await openSignedIn(store, {
    id: id(90),
    name: "Ama",
    profile: {},
    serverKey: btoa("k".repeat(32)),
  }))!;
  const queue = createChangeQueue({
    store,
    vault,
    locked: createPageLocks(),
    explain: (error): SendFailure => ("code" in (error as object)
      ? {
          type: "refused",
          problem: { code: (error as { code: string }).code, title: "No", description: "No" },
        }
      : { type: "offline" }),
    kinds: {
      marks: createMarksKind({
        async save(_id, raw) {
          network();
          const body = raw as unknown as Body;
          if (!applied.has(body.change.id)) {
            if (body.version !== sheet.version) refuse("MARKS_CHANGED");
            sheet = withMarksChange(sheet, {
              marks: Object.fromEntries(body.marks.map(({ learner_id, ...mark }) => [learner_id, mark])),
              submit: body.publish,
            });
            sheet.version++;
            applied.add(body.change.id);
            state.saves++;
          }
          if (state.loseAnswers) throw new TypeError("Failed to fetch");
          return {
            data: structuredClone(sheet),
          };
        },
        async load() {
          network();
          return {
            data: structuredClone(sheet),
          };
        },
      }),
    },
  });
  return {
    state,
    queue,
    store,
    vault,
    scores: () => sheet.learners.map(learner => learner.score),
    current: () => structuredClone(sheet),
    colleague(marks: Record<string, ScoreMark>, submit = false) {
      sheet = withMarksChange(sheet, {
        marks: {
          ...scoresOf(sheet),
          ...marks,
        },
        submit,
      });
      sheet.version++;
    },
  };
}

describe("marks entered without internet", () => {
  it("sends the last version once when the connection returns", async () => {
    const { queue, state, scores, current } = await school();
    state.online = false;
    const start = current();
    await queue.add("marks", SHEET, changeOf(start, {
      [ADWOA]: score(12),
    }));
    await queue.add("marks", SHEET, changeOf(start, {
      [ADWOA]: score(14),
      [BABA]: score(9),
    }));
    state.online = true;
    await queue.send();
    expect(scores()).toEqual([14, 9]);
    expect(state.saves).toBe(1);
    expect(await queue.list()).toEqual([]);
  });

  it("saves once when the answer was lost", async () => {
    const { queue, state, scores, current } = await school();
    state.loseAnswers = true;
    await queue.submit("marks", SHEET, changeOf(current(), {
      [ADWOA]: score(12),
    }));
    expect(await queue.list()).toHaveLength(1);
    state.loseAnswers = false;
    await queue.send();
    expect(scores()).toEqual([12, null]);
    expect(state.saves).toBe(1);
  });

  it("puts marks of two people for different learners together", async () => {
    const { queue, scores, current, colleague } = await school();
    const start = current();
    colleague({
      [BABA]: score(7),
    });
    await queue.submit("marks", SHEET, changeOf(start, {
      [ADWOA]: score(12),
    }));
    expect(scores()).toEqual([12, 7]);
  });

  it("asks when both marked the same learner differently, and saves the choice", async () => {
    const { queue, scores, current, colleague } = await school();
    const start = current();
    colleague({
      [ADWOA]: score(8),
    });
    await queue.submit("marks", SHEET, changeOf(start, {
      [ADWOA]: score(12),
      [BABA]: score(5),
    }));
    const [change] = await queue.list();
    expect(change!.state).toBe("conflict");
    expect(scores()).toEqual([8, null]);
    await queue.resolve(change!.id, resolveSheet(
      change!.payload as MarksChange,
      change!.conflict as never,
      new Set([ADWOA]),
      null,
    ));
    await queue.send();
    expect(scores()).toEqual([12, 5]);
  });

  it("never removes a colleague's mark because this person had none", () => {
    const start = newSheet();
    const now = newSheet({
      [BABA]: score(7),
    });
    expect(mergeMarks(changeOf(start, {
      [ADWOA]: score(3),
    }), now)).toMatchObject({
      payload: {
        marks: {
          [ADWOA]: { score: 3 },
          [BABA]: { score: 7 },
        },
      },
    });
  });

  it("keeps a removed mark removed, and asks when it was changed meanwhile", () => {
    const start = newSheet({
      [ADWOA]: score(4),
    });
    const removed = changeOf(start, {
      [ADWOA]: score(null),
    });
    expect(mergeMarks(removed, start)).toMatchObject({
      payload: {
        marks: {
          [ADWOA]: { score: null },
        },
      },
    });
    expect(mergeMarks(removed, newSheet({
      [ADWOA]: score(6),
    }))).toHaveProperty("conflict");
  });

  it("asks for a reason when the assessment was published meanwhile", () => {
    const start = newSheet({
      [ADWOA]: score(4),
      [BABA]: score(5),
    });
    const now = structuredClone(start);
    now.assessment.status = "published";
    const mine = changeOf(start, {
      [ADWOA]: score(6),
    });
    expect(mergeMarks(mine, now)).toMatchObject({
      conflict: {
        submitted: true,
        learners: [
          { learner_id: ADWOA },
        ],
      },
    });
    expect(mergeMarks({ ...mine, correction_reason: "Added wrongly" }, now)).toHaveProperty("payload");
    // Only the comment is different: nothing is corrected.
    expect(mergeMarks(changeOf(start, {
      [ADWOA]: score(4, "Well done"),
    }), now)).toHaveProperty("payload");
  });

  it("shows the marks and average before they are sent", () => {
    const shown = withMarksChange(newSheet(), {
      marks: {
        [ADWOA]: score(10),
        [BABA]: { score: null, flag: "absent", comment: null },
      },
      submit: false,
    });
    expect(shown.assessment).toMatchObject({ marked: 2, average_percent: 50, status: "draft" });
  });
});

describe("marks kept on the device", () => {
  const url = (path: string) => new URL(`http://school.test${path}`);
  const SHEET_URL = `/api/assessment/assessments/${SHEET}/sheet?institution_id=${SCHOOL}`;
  function packOf(sheet: MarkSheet): AssessmentPack {
    return {
      institution_id: SCHOOL,
      academic_period_id: sheet.assessment.academic_period_id,
      learners: sheet.learners.map(({ score: _s, flag: _f, comment: _c, ...learner }) => learner),
      classes: [
        {
          class_group_id: sheet.assessment.class_group_id,
          locked_reason: null,
          members: sheet.learners.map(learner => ({
            learner_id: learner.learner_id,
            enrolled_on: "2026-09-01",
            left_on: null,
          })),
        },
      ],
      sheets: [
        {
          assessment: sheet.assessment,
          version: sheet.version,
          marks: Object.entries(scoresOf(sheet)).map(([learnerId, mark]) => ({ learner_id: learnerId, ...mark })),
        },
      ],
    };
  }

  it("keeps mark sheets and results, but not absences, which say who was ill", () => {
    expect(isKept(url(SHEET_URL))).toBe(true);
    expect(isKept(url("/api/assessment/results?class_group_id=1"))).toBe(true);
    expect(isKept(url("/api/attendance/absences"))).toBe(false);
    expect(isKept(url(`/api/family/learners/${SHEET}/absences`))).toBe(false);
    expect(isKept(url(`/api/family/learners/${SHEET}/schedule`))).toBe(true);
    expect(isKept(url(`/api/assessment/assessments/${SHEET}`))).toBe(false);
  });

  it("answers from what was loaded last", async () => {
    const { store, vault } = await school();
    const answers = createAnswers(store, vault);
    await answers.keepPack("assessment", packOf(newSheet({
      [ADWOA]: score(4),
    })));
    expect(await answers.find(url(SHEET_URL))).toMatchObject({
      data: {
        learners: [
          { score: 4 },
          { score: null },
        ],
      },
    });
    const later = newSheet({
      [ADWOA]: score(9),
    });
    await answers.keep(url(SHEET_URL), { data: later });
    expect(await answers.find(url(SHEET_URL))).toEqual({ data: later });
  });

  it("filters the list of the term, and has no other term", async () => {
    const { store, vault } = await school();
    const answers = createAnswers(store, vault);
    await answers.keepPack("assessment", packOf(newSheet()));
    const list = (query: string) => answers.find(url(`/api/assessment/assessments?institution_id=${SCHOOL}&${query}`));
    expect(await list(`academic_period_id=${id(53)}&class_group_id=${id(50)}`)).toMatchObject({
      data: [
        { id: SHEET },
      ],
    });
    expect(await list(`academic_period_id=${id(53)}&class_group_id=${id(99)}`)).toEqual({ data: [] });
    expect(await list(`academic_period_id=${id(98)}`)).toBeUndefined();
  });

  it("removes what it kept of a school somebody lost", async () => {
    const { store, vault } = await school();
    const answers = createAnswers(store, vault);
    const other = id(97);
    const list = (institution: string) => url(`/api/academics/classes?institution_id=${institution}`);
    await answers.keepPack("assessment", packOf(newSheet()));
    await answers.keep(list(SCHOOL), {
      data: ["ours"],
    });
    await answers.keep(list(other), {
      data: ["theirs"],
    });

    await answers.keep(url("/api/institutions"), {
      data: [
        { id: SCHOOL },
        { id: other },
      ],
    });
    expect(await answers.find(list(SCHOOL))).toEqual({
      data: ["ours"],
    });

    await answers.keep(url("/api/institutions"), {
      data: [
        { id: other },
      ],
    });
    expect(await answers.find(list(SCHOOL))).toBeUndefined();
    expect(await answers.find(url(SHEET_URL))).toBeUndefined();
    expect(await answers.find(list(other))).toEqual({
      data: ["theirs"],
    });
  });
});
