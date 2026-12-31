import type { DeviceChange, ServerToast } from "@athena/contracts";
import type { RunLocked } from "./locks";
import type { DeviceStore, DeviceWrite } from "./store";
import type { Sealed, Vault } from "./vault";
import { uuidv7 } from "@athena/domain-kit";

export type ChangeState
  /** Goes to the server as soon as it can. */
  = "waiting"
  /** The server said no: a person has to correct or discard it. */
    | "refused"
  /** Somebody else changed the same thing: a person chooses. */
    | "conflict";

export interface QueuedChange<P = unknown, C = unknown> {
  id: string;
  kind: string;
  /** The record it changes. Changes of one record are sent in the order they were made. */
  target: string;
  payload: P;
  madeAt: string;
  state: ChangeState;
  /** It may have reached the server, even when no answer came back, so its content must not change. */
  attempted: boolean;
  problem: (Pick<ServerToast, "title" | "description"> & { code: string }) | null;
  conflict: C | null;
  /** The refused change this one corrects, so the school can see how that ended. */
  corrects?: string;
}

export type Reconciled<P, C> = { payload: P } | { conflict: C };

/** What the queue has to know about one kind of change. */
export interface ChangeKind<P, R, C> {
  send: (payload: P, change: DeviceChange) => Promise<R>;
  /** Joins a change with an earlier one that was never sent; null keeps both. */
  combine: (earlier: P, later: P) => P | null;
  /** After a refusal: how to go on, or null when only a person can. May ask the server. */
  reconcile: (payload: P, code: string) => Promise<Reconciled<P, C> | null>;
  /** Prepares the next change of the same record, now that `sent` was answered with `result`. */
  follow: (next: P, sent: P, result: R) => Reconciled<P, C>;
  /**
   * Brings a later, unsent change of the same record up to date when the content of the one before it was
   * changed from `before` to `after`, so it does not bring back what was just settled.
   */
  rebase?: (next: P, before: P, after: P) => P;
  /** The records (`kind:target`) that have to reach the server first, when they are still on this device. */
  needs?: (payload: P) => string | string[];
}

/** What the server answered. `later` keeps the change waiting; `signIn` means nobody (or someone else) is signed in. */
export type SendFailure
  = { type: "offline" }
    | { type: "later"; problem?: QueuedChange["problem"] }
    | { type: "signIn" }
    | { type: "refused"; problem: NonNullable<QueuedChange["problem"]> };

export type ChangeOutcome
  = { state: "sent"; result: unknown }
    | { state: ChangeState; change: QueuedChange };

export interface SendReport {
  /** Why it stopped before the end, if it did. */
  stopped: "offline" | "signIn" | null;
  sent: Map<string, unknown>;
}

const MOST_RECONCILES = 3;

/** What became of a change. `refused` again and again counts for the first one. */
export type Settled = "sent" | "refused" | "discarded";

/** How the server knows a refused change, also after it was corrected. */
export const reportedId = ({ id, corrects }: Pick<QueuedChange, "id" | "corrects">) => corrects ?? id;

const recordOf = ({ kind, target }: Pick<QueuedChange, "kind" | "target">) => `${kind}:${target}`;

/** Changes made on this device, kept until the server has answered. */
export function createChangeQueue({
  store,
  vault,
  kinds,
  locked,
  explain,
  connected = () => true,
  changed = () => {},
  settled = () => {},
  now = Date.now,
}: {
  store: DeviceStore;
  vault: Vault;
  kinds: Record<string, ChangeKind<any, any, any>>;
  locked: RunLocked;
  explain: (error: unknown) => SendFailure;
  /** False when the device knows it has no connection, so nothing is tried and unsent changes can still join. */
  connected?: () => boolean;
  /** Something in the queue is different now. */
  changed?: () => void;
  /** The server took or refused a change, or a person discarded it. */
  settled?: (change: QueuedChange, outcome: Settled) => void;
  now?: () => number;
}) {
  const { owner } = vault;
  /** Short: reading and writing the queue. */
  const edit = <T>(work: () => Promise<T>) => locked(`athena-queue-${owner}`, work);

  type Entry = { key: string; change: QueuedChange };

  async function load(): Promise<Entry[]> {
    const entries = await store.list("changes", owner);
    return Promise.all(entries.map(async ({ key, value }) => ({
      key,
      change: await vault.open<QueuedChange>(value as Sealed, `changes:${key}`),
    })));
  }

  async function put({ key, change }: Entry): Promise<DeviceWrite> {
    return {
      type: "put",
      collection: "changes",
      entry: { owner, key, value: await vault.seal(change, `changes:${key}`) },
    };
  }

  const remove = ({ key }: Entry): DeviceWrite => ({
    type: "remove",
    collection: "changes",
    owner,
    key,
  });

  const needsOf = (change: QueuedChange): string[] => [kinds[change.kind]!.needs?.(change.payload) ?? []].flat();

  /** What a new version of `earlier` corrects. */
  const correctionOf = (earlier?: QueuedChange) => (earlier && (earlier.corrects || earlier.state === "refused")
    ? {
        corrects: reportedId(earlier),
      }
    : {});

  function create(kind: string, target: string, payload: unknown, earlier?: QueuedChange): QueuedChange {
    return {
      ...correctionOf(earlier),
      id: uuidv7(now()),
      kind,
      target,
      payload,
      madeAt: new Date(now()).toISOString(),
      state: "waiting",
      attempted: false,
      problem: null,
      conflict: null,
    };
  }

  /** Keeps a change on the device. What it replaces: an unsent one it can join, or one that needed attention. */
  async function add(kind: string, target: string, payload: unknown): Promise<QueuedChange> {
    const change = await edit(async () => {
      const entries = await load();
      const same = entries.filter(entry => entry.change.kind === kind && entry.change.target === target);
      const last = same.at(-1);
      const writes: DeviceWrite[] = [];
      let earlier: QueuedChange | undefined;

      if (same.some(entry => entry.change.state !== "waiting")) {
        // The person has seen the problem and saved again: that is their answer to it.
        earlier = same.find(entry => entry.change.state !== "waiting")?.change;
        writes.push(...same.map(remove));
      }
      else if (last && !last.change.attempted) {
        const joined: unknown = kinds[kind]!.combine(last.change.payload, payload);
        if (joined !== null) {
          payload = joined;
          earlier = last.change;
          writes.push(remove(last));
        }
      }

      const created = create(kind, target, payload, earlier);
      // Later than everything before it, also when the clock was set back.
      const order = Math.max(now(), ...entries.map(entry => Number(entry.key.split("-")[0]) + 1));
      writes.push(await put({ key: `${String(order).padStart(15, "0")}-${created.id}`, change: created }));
      await store.write(writes);
      return created;
    });
    changed();
    return change;
  }

  /**
   * Replaces the content of a change that is not on its way to the server, and lets it wait again. Null when
   * it is on its way or already there.
   */
  async function replace(id: string, payload: unknown): Promise<QueuedChange | null> {
    const change = await edit(async () => {
      const entry = (await load()).find(item => item.change.id === id);
      if (!entry || (entry.change.state === "waiting" && entry.change.attempted)) return null;
      const created = create(entry.change.kind, entry.change.target, payload, entry.change);
      await store.write([await put({ key: entry.key, change: created })]);
      return created;
    });
    changed();
    return change;
  }

  const list = async () => (await load()).map(entry => entry.change);

  /**
   * Removes a change and what was built on it: later changes of the same record, and what needs it. Waits
   * while changes are being sent, so nothing disappears that the server is saving.
   */
  async function discard(id: string): Promise<void> {
    const gone: QueuedChange[] = [];
    await locked(`athena-send-${owner}`, () => edit(async () => {
      const entries = await load();
      const from = entries.findIndex(entry => entry.change.id === id);
      if (from === -1) return;
      const record = recordOf(entries[from]!.change);
      const removed = entries.filter(({ change }, index) => (index >= from && recordOf(change) === record)
        || needsOf(change).includes(record));
      await store.write(removed.map(remove));
      gone.push(...removed.map(entry => entry.change));
    }));
    for (const change of gone) settled(change, "discarded");
    changed();
  }

  /** Puts an answer in place of a change that needed attention and lets it wait to be sent. */
  async function resolve(id: string, payload: unknown): Promise<void> {
    await update(id, change => ({
      ...create(change.kind, change.target, payload, change),
      madeAt: change.madeAt,
    }));
    changed();
  }

  async function update(id: string, edited: (change: QueuedChange) => QueuedChange): Promise<QueuedChange | null> {
    return edit(async () => {
      const entries = await load();
      const at = entries.findIndex(item => item.change.id === id);
      const entry = entries[at];
      if (!entry) return null;
      const change = edited(entry.change);
      const { rebase } = kinds[change.kind]!;
      const later = rebase && change.payload !== entry.change.payload
        ? entries.slice(at + 1).filter(item => recordOf(item.change) === recordOf(change) && !item.change.attempted)
        : [];
      await store.write(await Promise.all([
        put({ key: entry.key, change }),
        ...later.map(item => put({
          key: item.key,
          change: {
            ...item.change,
            payload: rebase!(item.change.payload, entry.change.payload, change.payload),
          },
        })),
      ]));
      return change;
    });
  }

  /** The change is done: removes it and moves the next one of the same record on to the new state. */
  async function finish(sent: QueuedChange, result: unknown): Promise<void> {
    await edit(async () => {
      const entries = await load();
      const entry = entries.find(item => item.change.id === sent.id);
      if (!entry) return;
      const writes = [
        remove(entry),
      ];
      const next = entries.find(item =>
        item !== entry && item.change.kind === sent.kind && item.change.target === sent.target);
      if (next && !next.change.attempted) {
        writes.push(await put({
          key: next.key,
          change: applyReconciled(next.change, kinds[sent.kind]!.follow(next.change.payload, sent.payload, result)),
        }));
      }
      await store.write(writes);
    });
  }

  /**
   * Sends what waits, oldest first. One tab does it at a time. A change that needs a person holds back the
   * later changes of its own record and what needs that record, and nothing else.
   */
  function send(): Promise<SendReport> {
    return locked(`athena-send-${owner}`, async () => {
      const report: SendReport = {
        stopped: null,
        sent: new Map(),
      };
      const held = new Set<string>();
      const reconciles = new Map<string, number>();

      for (;;) {
        const all = await list();
        const here = new Set(all.map(recordOf));
        const next = all.find((change) => {
          const record = recordOf(change);
          if (change.state !== "waiting") held.add(record);
          return change.state === "waiting" && !held.has(record) && !needsOf(change).some(needed => here.has(needed));
        });
        if (!next) return report;
        if (!connected()) {
          report.stopped = "offline";
          return report;
        }

        const change = await update(next.id, item => ({ ...item, attempted: true }));
        if (!change) continue;
        const kind = kinds[change.kind]!;
        try {
          const result: unknown = await kind.send(change.payload, {
            id: change.id,
            made_by: owner,
            made_at: change.madeAt,
          });
          await finish(change, result);
          report.sent.set(change.id, result);
          settled(change, "sent");
          changed();
        }
        catch (error) {
          const failure = explain(error);
          if (failure.type === "offline" || failure.type === "signIn") {
            report.stopped = failure.type;
            return report;
          }
          if (failure.type === "later") {
            const problem = failure.problem ?? null;
            await update(change.id, item => ({ ...item, problem }));
            changed();
            held.add(recordOf(change));
            continue;
          }

          const times = (reconciles.get(change.id) ?? 0) + 1;
          reconciles.set(change.id, times);
          let answer: Reconciled<unknown, unknown> | null = null;
          if (times <= MOST_RECONCILES) {
            try {
              answer = await kind.reconcile(change.payload, failure.problem.code);
            }
            catch {
              // The connection was lost in between: the same change is sent again later.
              held.add(recordOf(change));
              continue;
            }
          }
          // The server undid it, so its content may change.
          const after = await update(change.id, item => (answer
            ? applyReconciled({ ...item, attempted: false }, answer)
            : {
                ...item,
                attempted: false,
                state: "refused",
                problem: failure.problem,
              }));
          if (after?.state === "refused") settled(after, "refused");
          changed();
        }
      }
    });
  }

  /** Keeps a change and tries to send it at once. */
  async function submit(kind: string, target: string, payload: unknown): Promise<ChangeOutcome & { stopped: SendReport["stopped"] }> {
    const change = await add(kind, target, payload);
    const { sent, stopped } = await send();
    if (sent.has(change.id)) {
      return {
        state: "sent",
        result: sent.get(change.id),
        stopped,
      };
    }
    const kept = (await list()).find(item => item.id === change.id);
    // Gone without us: another tab has sent it.
    return kept
      ? { state: kept.state, change: kept, stopped }
      : { state: "sent", result: null, stopped };
  }

  return {
    owner,
    add,
    list,
    discard,
    resolve,
    replace,
    send,
    submit,
  };
}

export type ChangeQueue = ReturnType<typeof createChangeQueue>;

function applyReconciled(change: QueuedChange, answer: Reconciled<unknown, unknown>): QueuedChange {
  return "conflict" in answer
    ? { ...change, state: "conflict", conflict: answer.conflict }
    : { ...change, state: "waiting", payload: answer.payload };
}
