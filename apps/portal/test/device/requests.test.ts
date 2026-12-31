import type { DeviceChange, GuardianDetails, Learner, LearnersPack } from "@athena/contracts";
import type { GuardianChange, GuardianConflict } from "../../app/lib/device/guardianChange";
import type { QueuedChange, SendFailure, Settled } from "../../app/lib/device/queue";
import type { RequestChange, RequestToSend } from "../../app/lib/device/requestChange";
import { guardianDetails, updateLearnerGuardianRequestSchema } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { createAnswers } from "../../app/lib/device/answers";
import { createGuardianKind, guardianFields, guardianTarget, resolveGuardian, withGuardianChange } from "../../app/lib/device/guardianChange";
import { createPageLocks } from "../../app/lib/device/locks";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { createChangeQueue, reportedId } from "../../app/lib/device/queue";
import { deviceId } from "../../app/lib/device/receipts";
import { createRequestKind, fileToKeep } from "../../app/lib/device/requestChange";
import { openSignedIn } from "../../app/lib/device/vault";

const id = (n: number) => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;
const SCHOOL = id(1);
const ADWOA = id(11);
const MOTHER = id(21);

const link: Learner["guardians"][number] = {
  guardian: {
    id: MOTHER,
    title: null,
    first_name: "Akua",
    last_name: "Boateng",
    phone: "+233244000111",
    alt_phone: null,
    email: null,
    occupation: "Trader",
    address: null,
    preferred_language: null,
    has_portal_access: false,
  },
  relationship: "mother",
  is_primary: true,
  is_emergency_contact: true,
  is_fee_payer: false,
  can_pick_up: true,
  lives_with: true,
};
const adwoa = {
  id: ADWOA,
  institution_id: SCHOOL,
  first_name: "Adwoa",
  last_name: "Boateng",
  status: "active",
  guardians: [link],
} as Learner;

async function device() {
  const store = createMemoryStore();
  const vault = (await openSignedIn(store, {
    id: id(90),
    name: "Ama",
    profile: {},
    serverKey: btoa("k".repeat(32)),
  }))!;
  const state = { online: true, refuse: "", loseAnswers: false };
  const received: string[] = [];
  const requests: RequestToSend[] = [];
  const settled: [string, Settled][] = [];
  const school = {
    details: guardianFields(guardianDetails(link)),
  };
  const live = (): Learner => withGuardianChange(adwoa, {
    guardian_id: MOTHER,
    fields: school.details,
  } as GuardianChange);

  function arrive(name: string) {
    if (!state.online) throw new TypeError("offline");
    if (state.refuse) throw Object.assign(new Error("refused"), { code: state.refuse });
    received.push(name);
    if (state.loseAnswers) throw new TypeError("offline");
  }
  const open = () => createChangeQueue({
    store,
    vault,
    locked: createPageLocks(),
    connected: () => state.online,
    explain: (error): SendFailure => {
      const { code } = error as { code?: string };
      return code
        ? {
            type: "refused",
            problem: { code, title: "Refused", description: "No." },
          }
        : { type: "offline" };
    },
    settled: (change, outcome) => settled.push([
      reportedId(change),
      outcome,
    ]),
    kinds: {
      marks: createRequestKind(async ({ path }) => arrive(path)),
      admission: createRequestKind(async ({ path }) => arrive(path)),
      request: createRequestKind(async (request) => {
        arrive(request.path);
        requests.push(request);
        return { data: null };
      }),
      guardian: createGuardianKind({
        load: async () => live(),
        save: async (_edit, body) => {
          arrive("guardian");
          const input = updateLearnerGuardianRequestSchema.parse(body);
          if (input.base && JSON.stringify(guardianFields(input.base)) !== JSON.stringify(school.details)) {
            throw Object.assign(new Error("changed"), { code: "GUARDIAN_CHANGED" });
          }
          const { guardian, base: _base, change: _change, ...flags } = input;
          school.details = guardianFields({
            ...school.details,
            ...guardian,
            ...flags,
          } as GuardianDetails);
          return {
            data: live(),
          };
        },
      }),
    },
  });
  return {
    store,
    vault,
    state,
    school,
    received,
    requests,
    settled,
    queue: open(),
  };
}

function request(path: string, extra: Partial<RequestChange> = {}): RequestChange {
  return {
    action: "learner_class",
    institution_id: SCHOOL,
    name: "Adwoa Boateng",
    open: `/learners/${ADWOA}`,
    method: "POST",
    path,
    body: {},
    ...extra,
  };
}

describe("changes that are sent as they were made", () => {
  it("wait without internet and arrive in the order they were made", async () => {
    const { queue, state, received } = await device();
    state.online = false;
    expect((await queue.submit("request", "place:1", request("/class"))).state).toBe("waiting");
    await queue.submit("request", "announcement:1", request("/announcement"));
    state.online = true;
    await queue.send();
    expect(received).toEqual(["/class", "/announcement"]);
    expect(await queue.list()).toEqual([]);
  });

  it("are the same change when the answer was lost", async () => {
    const { queue, state, received } = await device();
    const sent: DeviceChange[] = [];
    state.loseAnswers = true;
    await queue.submit("request", "place:1", request("/class"));
    sent.push({ id: (await queue.list())[0]!.id } as DeviceChange);
    state.loseAnswers = false;
    await queue.send();
    expect(received).toEqual(["/class", "/class"]);
    expect(sent[0]!.id).toBeTruthy();
    expect(await queue.list()).toEqual([]);
  });

  it("wait for every record they need, also when one of those needs a person", async () => {
    const { queue, state, received } = await device();
    state.online = false;
    await queue.submit("marks", "a", request("/marks/a"));
    await queue.submit("marks", "b", request("/marks/b"));
    await queue.submit("request", "results", request("/publish", {
      needs: ["marks:a", "marks:b"],
    }));
    state.online = true;
    state.refuse = "PERIOD_CLOSED";
    await queue.send();
    state.refuse = "";
    await queue.send();
    expect(received).toEqual([]);
    const [first] = await queue.list();
    await queue.replace(first!.id, request("/marks/a"));
    await queue.send();
    expect(received).toEqual(["/marks/a"]);
    const second = (await queue.list()).find(change => change.target === "b")!;
    await queue.replace(second.id, request("/marks/b"));
    await queue.send();
    expect(received).toEqual(["/marks/a", "/marks/b", "/publish"]);
  });

  it("go with the new learner they belong to", async () => {
    const { queue, state } = await device();
    state.online = false;
    const { change } = await queue.submit("admission", ADWOA, request("/learners")) as { change: QueuedChange };
    await queue.submit("request", `photo:${ADWOA}`, request("/photo", { learner_id: ADWOA }));
    await queue.discard(change.id);
    expect(await queue.list()).toEqual([]);
  });

  it("send a kept photo as the same picture", async () => {
    const { queue, requests } = await device();
    const bytes = Uint8Array.from({ length: 600 }, (_, index) => index % 256);
    const file = await fileToKeep(new Blob([bytes], { type: "image/webp" }));
    await queue.submit("request", `photo:${ADWOA}`, request("/photo", { file }));
    expect(requests[0]!.file!.type).toBe("image/webp");
    expect(new Uint8Array(await requests[0]!.file!.arrayBuffer())).toEqual(bytes);
  });

  it("tell how a refused change ended, under the ID the school knows", async () => {
    const { queue, state, settled } = await device();
    state.refuse = "CLASS_FULL";
    const refused = await queue.submit("request", "place:1", request("/class")) as { change: QueuedChange };
    const known = refused.change.id;
    // Refused once more after it was corrected, then accepted.
    await queue.submit("request", "place:1", request("/other"));
    state.refuse = "";
    await queue.submit("request", "place:1", request("/third"));
    expect(settled).toEqual([
      [known, "refused"],
      [known, "refused"],
      [known, "sent"],
    ]);
  });
});

describe("a guardian changed without internet", () => {
  const edit = (base: GuardianDetails, fields: Partial<GuardianDetails>): GuardianChange => ({
    learner_id: ADWOA,
    guardian_id: MOTHER,
    institution_id: SCHOOL,
    name: "Akua Boateng",
    base,
    fields: {
      ...base,
      ...fields,
    },
    country: "GH",
  });
  const target = guardianTarget(ADWOA, MOTHER);

  it("is put together with what a colleague changed", async () => {
    const { queue, state, school } = await device();
    state.online = false;
    await queue.submit("guardian", target, edit(school.details, { occupation: "Teacher" }));
    school.details = { ...school.details, address: "Kumasi" };
    state.online = true;
    await queue.send();
    expect(await queue.list()).toEqual([]);
    expect(school.details).toMatchObject({ occupation: "Teacher", address: "Kumasi" });
  });

  it("asks a person when both changed the same detail", async () => {
    const { queue, state, school } = await device();
    state.online = false;
    await queue.submit("guardian", target, edit(school.details, { occupation: "Teacher", is_fee_payer: true }));
    school.details = { ...school.details, occupation: "Nurse" };
    state.online = true;
    await queue.send();
    const [change] = await queue.list() as QueuedChange<GuardianChange, GuardianConflict>[];
    expect(change).toMatchObject({
      state: "conflict",
      conflict: {
        fields: ["occupation"],
      },
    });
    expect(school.details.is_fee_payer).toBe(false);
    await queue.resolve(change!.id, resolveGuardian(change!.payload, change!.conflict!, new Set()));
    await queue.send();
    expect(school.details).toMatchObject({ occupation: "Nurse", is_fee_payer: true });
  });

  it("shows the change on the learner until the school has it", () => {
    const { base } = edit(guardianFields(guardianDetails(link)), {});
    const shown = withGuardianChange(adwoa, edit(base, { phone: "+233200000000" }));
    expect(shown.guardians[0]!.guardian.phone).toBe("+233200000000");
    expect(adwoa.guardians[0]!.guardian.phone).toBe("+233244000111");
  });
});

describe("what a device keeps", () => {
  it("has one ID that stays", () => {
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    expect(deviceId(storage)).toBe(deviceId(storage));
  });

  it("has health notes only when they were loaded for an approved device", async () => {
    const { store, vault } = await device();
    const answers = createAnswers(store, vault);
    const url = new URL(`/api/learners/${ADWOA}`, "https://akoma.example");
    const health = { medical_notes: "Asthma", special_needs: null };
    const pack = (learner: Learner) => ({
      institution_id: SCHOOL,
      every_learner: true,
      learners: [learner],
      next: null,
    }) as unknown as LearnersPack;

    await answers.keepPack("learners", pack(adwoa));
    await answers.keep(url, {
      data: { ...adwoa, health },
    });
    expect(await answers.find(url)).toEqual({ data: adwoa });

    await answers.keepPack("learners", pack({ ...adwoa, health }));
    await answers.keep(url, {
      data: { ...adwoa, health },
    });
    expect(await answers.find(url)).toMatchObject({
      data: { health },
    });
  });

  it("lists the last changes that were sent, newest first", async () => {
    const { store, vault } = await device();
    const answers = createAnswers(store, vault);
    for (let n = 0; n < 55; n++) {
      await answers.addSent({
        id: id(n),
        kind: "marks",
        name: `Test ${n}`,
        madeAt: "",
        sentAt: "",
      });
    }
    const sent = await answers.findSent();
    expect(sent).toHaveLength(50);
    expect(sent[0]!.name).toBe("Test 54");
  });
});
