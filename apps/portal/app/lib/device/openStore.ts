import type { DeviceStore } from "./store";

/** Where a device keeps its data. Change it here, and nowhere else, to use another store. */
export async function openDeviceStore(): Promise<DeviceStore> {
  // Loaded on demand: most people never work offline.
  const { createIndexedDbStore } = await import("./indexedDbStore");
  const store = createIndexedDbStore("athena-device");
  // Private windows of some browsers offer the database but refuse to open it.
  await store.list("people");
  return store;
}
