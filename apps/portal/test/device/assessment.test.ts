import type { AssessmentPack, AssessmentSummary } from "@athena/contracts";
import type { MarksChange } from "../../app/lib/device/marksChange";
import type { SendFailure } from "../../app/lib/device/queue";
import { createAssessmentRequestSchema, newSheetFromPack } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { createAssessmentKind } from "../../app/lib/device/assessmentChange";
import { createPageLocks } from "../../app/lib/device/locks";
import { createMarksKind } from "../../app/lib/device/marksChange";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { createChangeQueue } from "../../app/lib/device/queue";
import { openSignedIn } from "../../app/lib/device/vault";
import { keepTyped } from "../../app/utils/unsentChanges";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const NEW = id(60);
const [ADWOA, BABA, ESI] = [
  id(1),
  id(2),
  id(3),
];

const assessment: AssessmentSummary = {
  id: NEW,
  institution_id: id(51),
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
  roster: 0,
  average_percent: null,
  published_at: null,
  updated_at: "2027-01-11T08:00:00Z",
};

const marks: MarksChange = {
  institution_id: id(51),
  assessment_id: NEW,
  title: "Exercise 1",
  class_name: "Basic 4 Gold",
  course_name: "Mathematics",
  version: 1,
  base: {},
  submit: false,
  correction_reason: null,
  marks: {
    [ADWOA]: { score: 12, flag: null, comment: null },
  },
};

async function device() {
  const calls: string[] = [];
  const state = { online: true, refuse: "", loseAnswers: false };
  const added = new Map<string, Record<string, unknown>>();
  const answer = <T>(value: T): T => {
    if (state.loseAnswers) throw new TypeError("Failed to fetch");
    return value;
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
    connected: () => state.online,
    explain: (error): SendFailure => (error instanceof TypeError
      ? { type: "offline" }
      : {
          type: "refused",
          problem: { code: (error as Error).message, title: "No", description: "No" },
        }),
    kinds: {
      assessment: createAssessmentKind(async (body) => {
        // What is sent has to be what the server accepts.
        createAssessmentRequestSchema.parse(body);
        if (state.refuse) throw new Error(state.refuse);
        const known = added.has(String(body["id"]));
        added.set(String(body["id"]), body);
        calls.push(known
          ? "assessment again"
          : `assessment ${String(body["title"])}`);
        return answer({ data: assessment });
      }),
      marks: createMarksKind({
        save: async (assessmentId) => {
          if (!added.has(assessmentId)) throw new Error("ASSESSMENT_NOT_FOUND");
          calls.push("marks");
          return answer({
            data: { assessment, version: 2, learners: [] },
          } as never);
        },
        load: async () => Promise.reject(new Error("not asked")),
      }),
    },
  });
  return { queue, state, calls };
}

describe("an assessment added without internet", () => {
  it("arrives before its marks", async () => {
    const { queue, state, calls } = await device();
    state.online = false;
    await queue.submit("assessment", NEW, { assessment });
    await queue.submit("marks", NEW, marks);
    state.online = true;
    await queue.send();
    expect(calls).toEqual(["assessment Exercise 1", "marks"]);
    expect(await queue.list()).toEqual([]);
  });

  it("keeps its marks back when the school refuses it, and sends both once it is corrected", async () => {
    const { queue, state, calls } = await device();
    state.online = false;
    await queue.submit("assessment", NEW, { assessment });
    await queue.submit("marks", NEW, marks);
    state.online = true;
    state.refuse = "DATE_OUTSIDE_PERIOD";
    await queue.send();
    expect((await queue.list()).map(change => change.state)).toEqual(["refused", "waiting"]);
    expect(calls).toEqual([]);

    state.refuse = "";
    const [refused] = await queue.list();
    await queue.replace(refused!.id, {
      assessment: { ...assessment, title: "Exercise 2" },
    });
    await queue.send();
    expect(calls).toEqual(["assessment Exercise 2", "marks"]);
    expect(await queue.list()).toEqual([]);
  });

  it("takes its marks along when it is discarded", async () => {
    const { queue, state } = await device();
    state.online = false;
    const { change } = await queue.submit("assessment", NEW, { assessment }) as { change: { id: string } };
    await queue.submit("marks", NEW, marks);
    await queue.submit("marks", id(61), {
      ...marks,
      assessment_id: id(61),
    });
    await queue.discard(change.id);
    expect((await queue.list()).map(({ target }) => target)).toEqual([
      id(61),
    ]);
  });

  it("cannot be changed while it may have arrived already", async () => {
    const { queue, state, calls } = await device();
    state.loseAnswers = true;
    await queue.submit("assessment", NEW, { assessment });
    const [change] = await queue.list();
    expect(await queue.replace(change!.id, { assessment })).toBeNull();
    state.loseAnswers = false;
    await queue.send();
    expect(calls).toEqual(["assessment Exercise 1", "assessment again"]);
    expect(await queue.replace(change!.id, { assessment })).toBeNull();
  });
});

describe("its mark sheet", () => {
  const learner = (learnerId: string) => ({
    learner_id: learnerId,
    admission_number: "1",
    first_name: "Ama",
    middle_name: null,
    last_name: "Mensah",
    preferred_name: null,
    sex: null,
    learner_status: "active" as const,
  });
  const pack: AssessmentPack = {
    institution_id: id(51),
    academic_period_id: id(53),
    learners: [ADWOA, BABA, ESI].map(learner),
    classes: [
      {
        class_group_id: id(50),
        locked_reason: null,
        members: [
          { learner_id: ADWOA, enrolled_on: "2026-09-01", left_on: null },
          { learner_id: BABA, enrolled_on: "2026-09-01", left_on: "2026-10-01" },
          { learner_id: ESI, enrolled_on: "2026-11-01", left_on: null },
        ],
      },
    ],
    sheets: [],
  };
  const ids = (heldOn: string | null) =>
    newSheetFromPack(pack, { ...assessment, held_on: heldOn })?.learners.map(item => item.learner_id);

  it("has the class on its date, or during the term without one", () => {
    expect(ids(null)).toEqual([ADWOA, BABA, ESI]);
    expect(ids("2026-09-15")).toEqual([ADWOA, BABA]);
    expect(ids("2026-10-01")).toEqual([ADWOA]);
    expect(ids("2026-11-01")).toEqual([ADWOA, ESI]);
    expect(newSheetFromPack(pack, assessment)?.assessment.roster).toBe(3);
  });

  it("is missing for a class or term that is not on the device", () => {
    expect(newSheetFromPack(pack, {
      ...assessment,
      class_group_id: id(70),
    })).toBeNull();
    expect(newSheetFromPack(pack, {
      ...assessment,
      academic_period_id: id(71),
    })).toBeNull();
  });
});

describe("typing while earlier marks are sent", () => {
  it("stays, unless the server has something new for that learner", () => {
    const shown = { a: 1, b: 2, c: 3, d: 4 };
    const typed = { a: 9, b: 8, c: 3 };
    expect(keepTyped<number>(typed, shown, { a: 1, b: 7, c: 5, d: 4 })).toEqual({ a: 9, b: 7, c: 5 });
  });
});
