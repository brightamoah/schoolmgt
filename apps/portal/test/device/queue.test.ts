import type { ClassRegister, Mark } from "@athena/contracts";
import type { SendFailure } from "../../app/lib/device/queue";
import type { RegisterChange, RegisterConflict } from "../../app/lib/device/registerChange";
import { describe, expect, it } from "vitest";
import { createPageLocks } from "../../app/lib/device/locks";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { createChangeQueue } from "../../app/lib/device/queue";
import {
  createRegisterKind,
  marksOf,
  registerTarget,
  withRegisterChange,
} from "../../app/lib/device/registerChange";
import { resolveSheet } from "../../app/lib/device/sheetChange";
import { openSignedIn } from "../../app/lib/device/vault";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const [ADWOA, BABA, CARL] = [
  id(1),
  id(2),
  id(3),
];
function mark(status: Mark["status"]): Mark {
  return {
    status,
    reason: null,
    minutes_late: null,
    note: null,
  };
}

/** The academic service in memory: versions, submitted registers and "each change once", as the real one does it. */
function school() {
  const register: ClassRegister = {
    class_group_id: id(50),
    institution_id: id(51),
    class_name: "Basic 4 Gold",
    level_name: null,
    date: "2027-01-11",
    session: "daily",
    sessions: ["daily"],
    year: {
      id: id(52),
      name: "2026/2027",
      status: "active",
    },
    period: null,
    register_id: null,
    status: null,
    version: 0,
    taken_by: null,
    submitted_by: null,
    submitted_at: null,
    updated_at: null,
    editable: true,
    locked_reason: null,
    learners: [ADWOA, BABA, CARL].map((learnerId, index) => ({
      learner_id: learnerId,
      admission_number: String(index),
      first_name: ["Adwoa", "Baba", "Carl"][index]!,
      middle_name: null,
      last_name: "Mensah",
      preferred_name: null,
      sex: null,
      learner_status: "active",
      mark: null,
      approved_absence: null,
    })),
    corrections: [],
  };
  const applied = new Set<string>();
  const state = {
    wifi: true,
    online: true,
    loseAnswers: false,
    saves: 0,
    status: 0,
  };

  const refuse = (status: number, code: string) => {
    throw Object.assign(new Error(code), { status, code });
  };
  type Body = { version: number; submit: boolean; correction_reason: string | null; change: { id: string }; marks: ({ learner_id: string } & Mark)[] };

  function apply(body: Body) {
    if (applied.has(body.change.id)) return;
    if (body.version !== register.version) refuse(409, "REGISTER_CHANGED");
    if (body.marks.some(item => !register.learners.some(learner => learner.learner_id === item.learner_id))) refuse(422, "LEARNER_NOT_IN_CLASS");
    const statusOf = (learnerId: string) => register.learners.find(item => item.learner_id === learnerId)!.mark?.status;
    if (register.status === "submitted" && !body.correction_reason && body.marks.some(item => statusOf(item.learner_id) !== item.status)) {
      refuse(422, "CORRECTION_REASON_REQUIRED");
    }
    for (const { learner_id, ...value } of body.marks) register.learners.find(item => item.learner_id === learner_id)!.mark = value;
    if (body.submit && register.learners.some(learner => !learner.mark)) refuse(422, "REGISTER_INCOMPLETE");
    register.status = body.submit
      ? "submitted"
      : register.status ?? "draft";
    register.version++;
    applied.add(body.change.id);
    state.saves++;
  }

  const network = () => {
    if (!state.online) throw new TypeError("Failed to fetch");
    if (state.status) refuse(state.status, "BUSY");
  };
  return {
    register,
    state,
    /** Somebody else saves from another device. */
    colleague(marks: Record<string, Mark["status"]>, submit = false) {
      for (const [learnerId, status] of Object.entries(marks)) {
        register.learners.find(item => item.learner_id === learnerId)!.mark = mark(status);
      }
      register.status = submit
        ? "submitted"
        : register.status ?? "draft";
      register.version++;
    },
    async save(body: Record<string, unknown>) {
      network();
      apply(body as Body);
      if (state.loseAnswers) throw new TypeError("Failed to fetch");
      return {
        data: structuredClone(register),
      };
    },
    async load() {
      network();
      return structuredClone(register);
    },
  };
}

function explain(error: unknown): SendFailure {
  const { status, code } = error as { status?: number; code?: string };
  if (!status) return { type: "offline" };
  if (status === 401) return { type: "signIn" };
  if (status >= 500) return { type: "later" };
  return {
    type: "refused",
    problem: { code: code!, title: "Not saved", description: code! },
  };
}

async function setup() {
  const server = school();
  const store = createMemoryStore();
  const vault = (await openSignedIn(store, {
    id: id(99),
    name: "Ama",
    profile: {},
    serverKey: btoa("k".repeat(32)),
  }))!;
  const open = (locked = createPageLocks()) => createChangeQueue({
    store,
    vault,
    kinds: {
      register: createRegisterKind(server),
    },
    locked,
    explain,
    connected: () => server.state.wifi,
  });
  const queue = open();
  const base = structuredClone(server.register);
  /** Saves the page as it is on this device: the last known register with these marks. */
  const save = (marks: Record<string, Mark["status"]>, options: Partial<RegisterChange> = {}, from = base) => queue.submit(
    "register",
    registerTarget(from),
    {
      institution_id: from.institution_id,
      class_group_id: from.class_group_id,
      class_name: from.class_name,
      date: from.date,
      session: from.session,
      version: from.version,
      base: marksOf(from),
      submit: false,
      correction_reason: null,
      marks: Object.fromEntries(Object.entries(marks).map(([key, status]) => [
        key,
        mark(status),
      ])),
      ...options,
    } satisfies RegisterChange,
  );
  const statuses = () => server.register.learners.map(learner => learner.mark?.status ?? null);
  return {
    server,
    store,
    queue,
    open,
    save,
    statuses,
    base,
  };
}

const ALL = { [ADWOA]: "present", [BABA]: "absent", [CARL]: "present" } as const;

describe("a register without internet", () => {
  it("is sent at once when there is a connection, and leaves nothing behind", async () => {
    const { queue, save, statuses } = await setup();
    expect(await save(ALL, { submit: true })).toMatchObject({ state: "sent" });
    expect(statuses()).toEqual(["present", "absent", "present"]);
    expect(await queue.list()).toEqual([]);
  });

  it("waits on the device, encrypted, and arrives after the browser was closed", async () => {
    const { server, store, save, open, statuses } = await setup();
    server.state.online = false;
    expect(await save(ALL, { submit: true })).toMatchObject({ state: "waiting", stopped: "offline" });
    expect(new TextDecoder().decode(((await store.list("changes"))[0]!.value as { data: ArrayBuffer }).data)).not.toContain("Basic 4");

    server.state.online = true;
    const later = open();
    expect((await later.send()).sent.size).toBe(1);
    expect(statuses()).toEqual(["present", "absent", "present"]);
    expect(server.register.status).toBe("submitted");
    expect(await later.list()).toEqual([]);
  });

  it("counts once when the answer was lost", async () => {
    const { server, queue, save } = await setup();
    server.state.loseAnswers = true;
    expect(await save(ALL)).toMatchObject({ state: "waiting" });
    server.state.loseAnswers = false;
    await queue.send();
    await queue.send();
    expect(server.state.saves).toBe(1);
    expect(await queue.list()).toEqual([]);
  });

  it("joins several saves that were never sent into one", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.wifi = false;
    await save({ [ADWOA]: "absent" });
    await save({ [ADWOA]: "present", [BABA]: "present" });
    await save(ALL, { submit: true });
    expect(await queue.list()).toHaveLength(1);
    server.state.wifi = true;
    await queue.send();
    expect(server.state.saves).toBe(1);
    expect(statuses()).toEqual(["present", "absent", "present"]);
  });

  it("does not lose a second save made while the first one's answer was lost", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.loseAnswers = true;
    await save({ [ADWOA]: "absent" });
    server.state.loseAnswers = false;
    server.state.online = false;
    await save({ [ADWOA]: "present", [BABA]: "late" });
    expect(await queue.list()).toHaveLength(2);
    server.state.online = true;
    await queue.send();
    expect(statuses()).toEqual(["present", "late", null]);
    expect(await queue.list()).toEqual([]);
  });

  it("is sent by one tab only", async () => {
    const { server, queue, open, save } = await setup();
    server.state.online = false;
    await save(ALL);
    server.state.online = true;
    // Two tabs share the browser's locks.
    const locks = createPageLocks();
    await Promise.all([
      open(locks).send(),
      open(locks).send(),
    ]);
    expect(server.state.saves).toBe(1);
    expect(await queue.list()).toEqual([]);
  });
});

describe("when a colleague changed the same register", () => {
  it("joins marks of different learners by itself", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.online = false;
    await save({ [ADWOA]: "present" });
    server.colleague({ [CARL]: "sick" });
    server.state.online = true;
    await queue.send();
    expect(statuses()).toEqual(["present", null, "sick"]);
    expect(await queue.list()).toEqual([]);
  });

  it("asks a person when both marked the same learner, and changes nothing until then", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.online = false;
    await save({ [ADWOA]: "present", [BABA]: "present" });
    server.colleague({ [ADWOA]: "absent" });
    server.state.online = true;
    await queue.send();

    const [change] = await queue.list();
    const conflict = change!.conflict as RegisterConflict;
    expect(change).toMatchObject({ state: "conflict" });
    expect(conflict.learners).toMatchObject([
      {
        name: "Adwoa Mensah",
        mine: { status: "present" },
        theirs: { status: "absent" },
      },
    ]);
    expect(statuses()).toEqual(["absent", null, null]);

    await queue.resolve(change!.id, resolveSheet(change!.payload as RegisterChange, conflict, new Set([ADWOA]), null));
    await queue.send();
    expect(statuses()).toEqual(["present", "present", null]);
  });

  it("keeps the colleague's mark when the person chooses it", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.online = false;
    await save({ [ADWOA]: "present", [BABA]: "present" });
    server.colleague({ [ADWOA]: "absent" });
    server.state.online = true;
    await queue.send();
    const [change] = await queue.list();
    await queue.resolve(change!.id, resolveSheet(change!.payload as RegisterChange, change!.conflict as RegisterConflict, new Set(), null));
    await queue.send();
    expect(statuses()).toEqual(["absent", "present", null]);
  });

  /** Two saves on this device: the first may have arrived, so the second waits behind it. */
  async function twoSaves() {
    const made = await setup();
    made.server.state.online = false;
    await made.save({ [ADWOA]: "present" });
    await made.save({ [ADWOA]: "present", [BABA]: "late" });
    expect(await made.queue.list()).toHaveLength(2);
    return made;
  }

  it("does not undo a choice with a later save that still had the old mark", async () => {
    const { server, queue, statuses } = await twoSaves();
    server.colleague({ [ADWOA]: "absent" });
    server.state.online = true;
    await queue.send();
    const [change] = await queue.list();
    await queue.resolve(change!.id, resolveSheet(change!.payload as RegisterChange, change!.conflict as RegisterConflict, new Set(), null));
    await queue.send();
    expect(statuses()).toEqual(["absent", "late", null]);
    expect(await queue.list()).toEqual([]);
  });

  it("does not undo a colleague's mark that was joined, with a later save", async () => {
    const made = await setup();
    const { server, queue, save, statuses } = made;
    await save(ALL);
    const from = structuredClone(server.register);
    server.state.online = false;
    await save({ ...ALL, [ADWOA]: "late" }, {}, from);
    await save({ ...ALL, [ADWOA]: "late", [BABA]: "sick" }, {}, from);
    server.colleague({ [CARL]: "excused" });
    server.state.online = true;
    await queue.send();
    expect(statuses()).toEqual(["late", "sick", "excused"]);
  });

  it("asks for a reason when the register was submitted in the meantime", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.online = false;
    await save({ [ADWOA]: "late" });
    server.colleague({ [ADWOA]: "present", [BABA]: "present", [CARL]: "present" }, true);
    server.state.online = true;
    await queue.send();
    const [change] = await queue.list();
    const conflict = change!.conflict as RegisterConflict;
    expect(conflict.submitted).toBe(true);
    await queue.resolve(change!.id, resolveSheet(change!.payload as RegisterChange, conflict, new Set([ADWOA]), "Came at 9"));
    await queue.send();
    expect(statuses()).toEqual(["late", "present", "present"]);
  });

  it("leaves out a learner who left the class", async () => {
    const { server, queue, save, statuses } = await setup();
    server.state.online = false;
    await save(ALL, { submit: true });
    server.register.learners.pop();
    server.state.online = true;
    await queue.send();
    expect(statuses()).toEqual(["present", "absent"]);
    expect(await queue.list()).toEqual([]);
  });
});

describe("when the server refuses", () => {
  it("keeps the change with the reason and sends the others", async () => {
    const { server, queue, save, base } = await setup();
    server.state.online = false;
    await save({ [ADWOA]: "present" }, { submit: true });
    const other = { ...base, date: "2027-01-12" };
    await save(ALL, { submit: true }, other);
    server.state.online = true;
    await queue.send();
    expect(await queue.list()).toMatchObject([
      {
        state: "refused",
        problem: { code: "REGISTER_INCOMPLETE" },
      },
    ]);
    expect(server.state.saves).toBe(1);
  });

  it("replaces a refused change when the person saves again", async () => {
    const { server, queue, save } = await setup();
    expect(await save({ [ADWOA]: "present" }, { submit: true })).toMatchObject({ state: "refused" });
    server.state.saves = 0;
    expect(await save(ALL, { submit: true })).toMatchObject({ state: "sent" });
    expect(await queue.list()).toEqual([]);
  });

  it("forgets a discarded change", async () => {
    const { queue, save } = await setup();
    const answer = await save({ [ADWOA]: "present" }, { submit: true });
    await queue.discard((answer as { change: { id: string } }).change.id);
    expect(await queue.list()).toEqual([]);
  });

  it("stops until somebody signs in, and waits when the server is busy", async () => {
    const { server, queue, save } = await setup();
    server.state.status = 401;
    expect(await save(ALL)).toMatchObject({ state: "waiting", stopped: "signIn" });
    server.state.status = 503;
    expect(await queue.send()).toMatchObject({ stopped: null });
    expect(await queue.list()).toMatchObject([
      { state: "waiting" },
    ]);
    server.state.status = 0;
    await queue.send();
    expect(server.state.saves).toBe(1);
  });
});

describe("withRegisterChange", () => {
  it("shows the person's own marks and state on top of the server's", async () => {
    const { base } = await setup();
    const shown = withRegisterChange(base, {
      marks: {
        [BABA]: mark("late"),
      },
      submit: true,
    });
    expect(shown.status).toBe("submitted");
    expect(shown.learners.map(learner => learner.mark?.status ?? null)).toEqual([null, "late", null]);
  });
});
