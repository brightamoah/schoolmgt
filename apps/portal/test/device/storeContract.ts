import type { DeviceStore } from "../../app/lib/device/store";

function assertSame(actual: unknown, expected: unknown, what: string) {
  const text = (value: unknown) => JSON.stringify(value);
  if (text(actual) !== text(expected)) throw new Error(`${what}: expected ${text(expected)}, got ${text(actual)}`);
}

const entry = (owner: string, key: string, value: unknown) => ({ owner, key, value });

/**
 * What every `DeviceStore` has to do. It uses no test library, so it also runs in a real browser, against the
 * real database.
 */
export const storeContract: Record<string, (store: DeviceStore) => Promise<void>> = {
  "reads what was written, and nothing for an unknown key": async (store) => {
    await store.write([
      {
        type: "put",
        collection: "answers",
        entry: entry("ama", "day", {
          classes: [1, 2],
        }),
      },
    ]);
    assertSame(await store.read("answers", "ama", "day"), {
      classes: [1, 2],
    }, "read");
    assertSame(await store.read("answers", "ama", "week") === undefined, true, "unknown key");
    assertSame(await store.read("changes", "ama", "day") === undefined, true, "other collection");
  },
  "replaces an entry with the same owner and key": async (store) => {
    await store.write([
      {
        type: "put",
        collection: "answers",
        entry: entry("ama", "day", 1),
      },
    ]);
    await store.write([
      {
        type: "put",
        collection: "answers",
        entry: entry("ama", "day", 2),
      },
    ]);
    assertSame(await store.list("answers", "ama"), [
      entry("ama", "day", 2),
    ], "list");
  },
  "keeps bytes as they are": async (store) => {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    await store.write([
      {
        type: "put",
        collection: "people",
        entry: entry("ama", "person", { iv: bytes, data: bytes.buffer }),
      },
    ]);
    const read = await store.read("people", "ama", "person") as { iv: Uint8Array; data: ArrayBuffer };
    assertSame([...read.iv], [...bytes], "bytes");
    assertSame([
      ...new Uint8Array(read.data),
    ], [...bytes], "buffer");
  },
  "lists in the order of the keys, per owner or for everybody": async (store) => {
    await store.write(["b", "a", "c"].map(key => ({
      type: "put",
      collection: "changes",
      entry: entry("kofi", key, key),
    })));
    await store.write([
      {
        type: "put",
        collection: "changes",
        entry: entry("ama", "z", "z"),
      },
    ]);
    assertSame((await store.list("changes", "kofi")).map(item => item.key), ["a", "b", "c"], "own entries");
    assertSame((await store.list("changes")).map(item => item.key), ["z", "a", "b", "c"], "all entries");
  },
  "stores all changes of one call or none": async (store) => {
    let failed = false;
    try {
      await store.write([
        {
          type: "put",
          collection: "changes",
          entry: entry("ama", "1", "fine"),
        },
        {
          type: "put",
          collection: "answers",
          entry: entry("ama", "2", () => "a function cannot be stored"),
        },
      ]);
    }
    catch {
      failed = true;
    }
    assertSame(failed, true, "refuses a function");
    assertSame(await store.list("changes"), [], "nothing was left behind");
  },
  "puts and removes in one call": async (store) => {
    await store.write([
      {
        type: "put",
        collection: "changes",
        entry: entry("ama", "1", 1),
      },
    ]);
    await store.write([
      {
        type: "remove",
        collection: "changes",
        owner: "ama",
        key: "1",
      },
      {
        type: "put",
        collection: "changes",
        entry: entry("ama", "2", 2),
      },
    ]);
    assertSame(await store.list("changes"), [
      entry("ama", "2", 2),
    ], "list");
  },
  "forgets one owner everywhere and leaves the others": async (store) => {
    for (const collection of ["people", "answers", "changes"] as const) {
      await store.write(["ama", "kofi"].map(owner => ({
        type: "put",
        collection,
        entry: entry(owner, "1", owner),
      })));
    }
    await store.forget("ama");
    for (const collection of ["people", "answers", "changes"] as const) {
      assertSame((await store.list(collection)).map(item => item.owner), ["kofi"], collection);
    }
  },
};
