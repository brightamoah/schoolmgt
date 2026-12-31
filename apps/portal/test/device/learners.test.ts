import type { HeldReceipts, Learner, LearnersPack, Payment } from "@athena/contracts";
import type { LearnerChange, LearnerConflict, LearnerFields } from "../../app/lib/device/learnerChange";
import type { PaymentChange } from "../../app/lib/device/paymentChange";
import type { SendFailure } from "../../app/lib/device/queue";
import { createLearnerRequestSchema, recordPaymentRequestSchema, updateLearnerRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { createAnswers, isKept } from "../../app/lib/device/answers";
import { createAdmissionKind, createLearnerKind, learnerFields, mergeLearner, resolveLearner } from "../../app/lib/device/learnerChange";
import { createPageLocks } from "../../app/lib/device/locks";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { createPaymentKind } from "../../app/lib/device/paymentChange";
import { createChangeQueue } from "../../app/lib/device/queue";
import { createReceipts } from "../../app/lib/device/receipts";
import { openSignedIn } from "../../app/lib/device/vault";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const SCHOOL = id(1);
const ADWOA = id(11);
const KOFI = id(12);

const adwoa: Learner = {
  id: ADWOA,
  institution_id: SCHOOL,
  admission_number: "ALC/2026/0011",
  first_name: "Adwoa",
  middle_name: null,
  last_name: "Boateng",
  preferred_name: null,
  date_of_birth: "2016-03-01",
  sex: "female",
  status: "active",
  status_reason: null,
  residency: "day",
  house_id: null,
  photo_version: null,
  current_enrolment: null,
  admission_date: "2026-09-01",
  left_on: null,
  nationality: "GH",
  national_id: null,
  religion: null,
  home_language: null,
  previous_school: null,
  exam_index_number: null,
  has_portal_access: false,
  version: 1,
  created_at: "2026-09-01T08:00:00.000Z",
  guardians: [],
  enrolments: [],
};
const kofi: Learner = {
  ...adwoa,
  id: KOFI,
  first_name: "Kofi",
  last_name: "Asante",
  admission_number: "",
};

async function openVault(store = createMemoryStore()) {
  const vault = (await openSignedIn(store, {
    id: id(90),
    name: "Ama",
    profile: {},
    serverKey: btoa("k".repeat(32)),
  }))!;
  return { store, vault };
}

/** A device and a school that keeps versions, like the real one. */
async function device() {
  const { store, vault } = await openVault();
  const state = { online: true, refuse: "", loseAnswers: false };
  const school = new Map<string, Learner>([
    [
      ADWOA,
      { ...adwoa },
    ],
  ]);
  const payments = new Map<string, string>();
  const calls: string[] = [];
  const answer = <T>(value: T): T => {
    if (state.loseAnswers) throw new TypeError("Failed to fetch");
    return value;
  };
  const applied = new Set<string>();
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
      admission: createAdmissionKind(async (body) => {
        createLearnerRequestSchema.parse(body);
        if (state.refuse) throw new Error(state.refuse);
        const saved = {
          ...kofi,
          first_name: String(body["first_name"]),
          admission_number: "ALC/2026/0012",
        };
        school.set(KOFI, saved);
        calls.push("admission");
        return answer({ data: saved });
      }),
      learner: createLearnerKind({
        save: async (learnerId, body) => {
          const input = updateLearnerRequestSchema.parse(body);
          const now = school.get(learnerId)!;
          if (!applied.has(input.change!.id)) {
            if (input.version !== now.version) throw new Error("LEARNER_CHANGED");
            applied.add(input.change!.id);
            school.set(learnerId, {
              ...now,
              ...learnerFields(body as unknown as LearnerFields),
              version: now.version + 1,
            });
          }
          calls.push("learner");
          return answer({
            data: school.get(learnerId)!,
          });
        },
        load: async learnerId => school.get(learnerId)!,
      }),
      payment: createPaymentKind(async (body) => {
        const input = recordPaymentRequestSchema.parse(body);
        if (!school.has(input.learner_id)) throw new Error("LEARNER_NOT_FOUND");
        payments.set(input.request_id, input.receipt_number ?? "new number");
        calls.push("payment");
        return answer({ data: {} as Payment });
      }),
    },
  });
  return {
    queue,
    state,
    school,
    payments,
    calls,
  };
}

function edit(fields: Partial<LearnerFields>, from: Learner = adwoa): LearnerChange {
  const base = learnerFields(from);
  return {
    learner_id: from.id,
    institution_id: SCHOOL,
    name: "Adwoa Boateng",
    version: from.version,
    base,
    fields: {
      ...base,
      ...fields,
    },
  };
}

const admission = {
  learner: kofi,
  body: {
    institution_id: SCHOOL,
    first_name: "Kofi",
    last_name: "Asante",
    admission_date: "2026-09-01",
    admission_number: "",
  },
  guardians: [],
};

function payment(n: number, learnerId: string, number?: string): PaymentChange {
  return {
    payment: {} as Payment,
    body: {
      institution_id: SCHOOL,
      learner_id: learnerId,
      request_id: id(n),
      amount_minor: 5000,
      method: "cash",
      received_on: "2026-12-30",
      ...(number && { receipt_number: number }),
    },
  };
}

describe("details of a learner changed without internet", () => {
  it("join into one change and arrive", async () => {
    const { queue, state, school, calls } = await device();
    state.online = false;
    await queue.submit("learner", ADWOA, edit({ religion: "Christian" }));
    await queue.submit("learner", ADWOA, edit({ religion: "Christian", home_language: "Twi" }));
    state.online = true;
    await queue.send();
    expect(calls).toEqual(["learner"]);
    expect(school.get(ADWOA)).toMatchObject({ religion: "Christian", home_language: "Twi", version: 2 });
  });

  it("are put together with what someone else changed in the meantime", async () => {
    const { queue, state, school } = await device();
    state.online = false;
    await queue.submit("learner", ADWOA, edit({ religion: "Christian" }));
    school.set(ADWOA, { ...adwoa, previous_school: "Osu Primary", version: 4 });
    state.online = true;
    await queue.send();
    expect(await queue.list()).toEqual([]);
    expect(school.get(ADWOA)).toMatchObject({ religion: "Christian", previous_school: "Osu Primary" });
  });

  it("ask a person when both changed the same detail, and do what they choose", async () => {
    for (const keep of ["mine", "theirs"]) {
      const { queue, state, school } = await device();
      state.online = false;
      await queue.submit("learner", ADWOA, edit({ religion: "Christian", home_language: "Twi" }));
      school.set(ADWOA, { ...adwoa, religion: "Muslim", version: 2 });
      state.online = true;
      await queue.send();
      const [change] = await queue.list();
      expect(change).toMatchObject({
        state: "conflict",
        conflict: {
          fields: ["religion"],
        },
      });
      expect(school.get(ADWOA)?.religion).toBe("Muslim");

      const mine = new Set(keep === "mine"
        ? ["religion"]
        : []);
      await queue.resolve(change!.id, resolveLearner(change!.payload as LearnerChange, change!.conflict as LearnerConflict, mine));
      await queue.send();
      expect(school.get(ADWOA)).toMatchObject({
        religion: keep === "mine"
          ? "Christian"
          : "Muslim",
        home_language: "Twi",
      });
    }
  });

  it("are not applied twice when the answer was lost", async () => {
    const { queue, state, school } = await device();
    state.loseAnswers = true;
    await queue.submit("learner", ADWOA, edit({ religion: "Christian" }));
    await queue.submit("learner", ADWOA, edit({ religion: "Christian", home_language: "Twi" }));
    state.loseAnswers = false;
    await queue.send();
    expect(school.get(ADWOA)).toMatchObject({ religion: "Christian", home_language: "Twi", version: 3 });
  });

  it("treat an empty field and nothing as the same", () => {
    const base = learnerFields(adwoa);
    expect(mergeLearner(base, { ...base, religion: "" }, { ...base, religion: "Muslim" })).toMatchObject({
      fields: [],
      merged: { religion: "Muslim" },
    });
  });
});

describe("a learner admitted without internet", () => {
  it("arrives before their payment and later edits", async () => {
    const { queue, state, calls } = await device();
    state.online = false;
    await queue.submit("payment", id(40), payment(40, KOFI));
    await queue.submit("learner", KOFI, edit({ religion: "Christian" }, { ...kofi, admission_number: "ALC/2026/0012" }));
    await queue.submit("admission", KOFI, admission);
    state.online = true;
    await queue.send();
    expect(calls[0]).toBe("admission");
    expect(calls.toSorted()).toEqual(["admission", "learner", "payment"]);
    expect(await queue.list()).toEqual([]);
  });

  it("keeps the payment waiting while the school refuses them", async () => {
    const { queue, state, payments } = await device();
    state.refuse = "ADMISSION_NUMBER_TAKEN";
    await queue.submit("admission", KOFI, admission);
    await queue.submit("payment", id(40), payment(40, KOFI));
    expect((await queue.list()).map(change => change.state)).toEqual(["refused", "waiting"]);
    state.refuse = "";
    await queue.replace((await queue.list())[0]!.id, admission);
    await queue.send();
    expect(payments.size).toBe(1);
  });
});

describe("payments received without internet", () => {
  it("are never joined, not even two equal ones", async () => {
    const { queue, state, payments } = await device();
    state.online = false;
    await queue.submit("payment", id(41), payment(41, ADWOA));
    await queue.submit("payment", id(42), payment(42, ADWOA));
    state.online = true;
    await queue.send();
    expect(payments.size).toBe(2);
  });

  it("keep their number and are recorded once when the answer was lost", async () => {
    const { queue, state, payments } = await device();
    state.loseAnswers = true;
    await queue.submit("payment", id(41), payment(41, ADWOA, "RCT/2026/00007"));
    expect(await queue.list()).toHaveLength(1);
    state.loseAnswers = false;
    await queue.send();
    expect([...payments]).toEqual([
      [
        id(41),
        "RCT/2026/00007",
      ],
    ]);
  });
});

describe("receipt numbers set aside", () => {
  function numbers(owner = id(90), storage = new Map<string, string>()) {
    let held: HeldReceipts | undefined;
    const receipts = createReceipts({
      owner,
      storage: {
        getItem: key => storage.get(key) ?? null,
        setItem: (key, value) => void storage.set(key, value),
      },
      locked: createPageLocks(),
      read: async () => held,
      write: async (value) => {
        held = value;
      },
    });
    return { receipts, storage };
  }
  const held = (...list: string[]): HeldReceipts => ({
    institution_id: SCHOOL,
    validity: "year",
    numbers: list.map(number => ({ number, reserved_on: "2026-12-30" })),
  });

  it("are used once each, also when two payments are saved at the same moment", async () => {
    const { receipts } = numbers();
    expect(await receipts.take(SCHOOL, "2026-12-30")).toBeNull();
    await receipts.fill(held("1", "2"));
    const taken = await Promise.all([1, 2, 3].map(() => receipts.take(SCHOOL, "2026-12-30")));
    expect(taken).toEqual(["1", "2", null]);
  });

  it("are not used in another year", async () => {
    const { receipts } = numbers();
    await receipts.fill(held("1"));
    expect(await receipts.take(SCHOOL, "2027-01-02")).toBeNull();
  });

  it("do not come back in an answer that was on its way", async () => {
    const { receipts } = numbers();
    await receipts.fill(held("1", "2"));
    await receipts.take(SCHOOL, "2026-12-30");
    await receipts.fill(held("1", "2", "3"));
    expect(await receipts.take(SCHOOL, "2026-12-30")).toBe("2");
  });

  it("stay used after this was turned off and the data was removed", async () => {
    const { receipts, storage } = numbers();
    await receipts.fill(held("1", "2"));
    await receipts.take(SCHOOL, "2026-12-30");
    const { device_id } = receipts.request(SCHOOL);
    await receipts.stop(SCHOOL);
    expect(receipts.uses(SCHOOL)).toBe(false);

    const again = numbers(id(90), storage).receipts;
    expect(again.request(SCHOOL)).toEqual({
      institution_id: SCHOOL,
      device_id,
      in_use: ["1"],
    });
    // A colleague on the same device has numbers of their own.
    expect(numbers(id(91), storage).receipts.request(SCHOOL)).toEqual({ institution_id: SCHOOL, device_id, in_use: [] });
  });

  it("are forgotten once the school has the payment", async () => {
    const { receipts } = numbers();
    await receipts.fill(held("1"));
    await receipts.take(SCHOOL, "2026-12-30");
    receipts.settled("1");
    expect(receipts.request(SCHOOL).in_use).toEqual([]);
  });
});

describe("learners kept on this device", () => {
  const { health: _health, ...row } = adwoa;
  const pack: LearnersPack = {
    institution_id: SCHOOL,
    every_learner: false,
    next: null,
    classes: [],
    learners: [row],
  };
  const url = (path: string) => new URL(path, "https://akoma.localhost");

  it("never include health notes or learners somebody only looked at", async () => {
    const { store, vault } = await openVault();
    const answers = createAnswers(store, vault);
    await answers.keepPack("learners", pack);
    const opened = {
      ...adwoa,
      religion: "Christian",
      health: { medical_notes: "Asthma", special_needs: null },
    };
    await answers.keep(url(`/api/learners/${ADWOA}`), { data: opened });
    await answers.keep(url(`/api/learners/${KOFI}`), {
      data: { ...kofi, health: opened.health },
    });

    const found = await answers.find(url(`/api/learners/${ADWOA}`));
    expect(found).toMatchObject({
      data: { religion: "Christian" },
    });
    expect(JSON.stringify(found)).not.toContain("Asthma");
    expect(await answers.find(url(`/api/learners/${KOFI}`))).toBeUndefined();
  });

  it("leave with the school", async () => {
    const { store, vault } = await openVault();
    const answers = createAnswers(store, vault);
    await answers.keepPack("learners", pack);
    await answers.keepReceipts({ institution_id: SCHOOL, validity: "always", numbers: [] });
    await answers.keep(url("/api/institutions"), {
      data: [
        {
          id: id(2),
        },
      ],
    });
    expect(await answers.find(url(`/api/learners/${ADWOA}`))).toBeUndefined();
    expect(await answers.findReceipts(SCHOOL)).toBeUndefined();
  });

  it("do not catch other learner pages", () => {
    for (const path of [
      "export",
      "guardians/lookup",
      "cards",
      `${ADWOA}/attendance`,
      `${ADWOA}/photo`,
    ]) {
      expect(isKept(url(`/api/learners/${path}`))).toBe(false);
    }
  });
});
