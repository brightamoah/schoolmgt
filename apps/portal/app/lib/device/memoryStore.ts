import type { DeviceCollection, DeviceEntry, DeviceStore } from "./store";
import { DEVICE_COLLECTIONS } from "./store";

/** Keeps everything until the page is closed: for tests, and for browsers that refuse to store anything. */
export function createMemoryStore(): DeviceStore {
  const collections = new Map<DeviceCollection, Map<string, DeviceEntry>>(
    DEVICE_COLLECTIONS.map(name => [
      name,
      new Map(),
    ]),
  );
  const idOf = (owner: string, key: string) => JSON.stringify([owner, key]);

  return {
    async read(collection, owner, key) {
      return structuredClone(collections.get(collection)!.get(idOf(owner, key))?.value);
    },
    async list(collection, owner) {
      return [
        ...collections.get(collection)!.values(),
      ]
        .filter(entry => owner === undefined || entry.owner === owner)
        .sort((a, b) => compare(a.owner, b.owner) || compare(a.key, b.key))
        .map(entry => structuredClone(entry));
    },
    async write(changes) {
      // Copied first: a value that cannot be stored must not leave half of the changes behind.
      const ready = structuredClone(changes);
      for (const change of ready) {
        const entries = collections.get(change.collection)!;
        if (change.type === "put") entries.set(idOf(change.entry.owner, change.entry.key), change.entry);
        else entries.delete(idOf(change.owner, change.key));
      }
    },
    async forget(owner) {
      for (const entries of collections.values()) {
        for (const [id, entry] of entries) {
          if (entry.owner === owner) entries.delete(id);
        }
      }
    },
    close() {},
  };
}

function compare(a: string, b: string): number {
  if (a === b) return 0;
  return a < b
    ? -1
    : 1;
}
