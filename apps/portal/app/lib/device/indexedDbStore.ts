import type { Table } from "dexie";
import type { DeviceCollection, DeviceEntry, DeviceStore } from "./store";
import { Dexie } from "dexie";
import { DEVICE_COLLECTIONS } from "./store";

/** The browser's own database, through Dexie. Nothing outside this file knows about either. */
export function createIndexedDbStore(name: string): DeviceStore {
  const database = new Dexie(name);
  database.version(1).stores(Object.fromEntries(
    DEVICE_COLLECTIONS.map(collection => [collection, "[owner+key], owner"]),
  ));
  // A newer version of the app wants to change the structure in another tab. The next use opens it again.
  database.on("versionchange", () => database.close({ disableAutoOpen: false }));

  const table = (collection: DeviceCollection): Table<DeviceEntry, [string, string]> => database.table(collection);

  return {
    async read(collection, owner, key) {
      return (await table(collection).get([owner, key]))?.value;
    },
    async list(collection, owner) {
      return owner === undefined
        ? table(collection).orderBy("[owner+key]").toArray()
        : table(collection).where("[owner+key]").between([owner, Dexie.minKey], [owner, Dexie.maxKey]).toArray();
    },
    async write(changes) {
      await database.transaction("rw", database.tables, async () => {
        for (const change of changes) {
          if (change.type === "put") await table(change.collection).put(change.entry);
          else await table(change.collection).delete([change.owner, change.key]);
        }
      });
    },
    async forget(owner) {
      await database.transaction("rw", database.tables, async () => {
        for (const collection of DEVICE_COLLECTIONS) await table(collection).where("owner").equals(owner).delete();
      });
    },
    close() {
      database.close();
    },
  };
}
