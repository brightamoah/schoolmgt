/**
 * The only way anything is kept on a device. Pages, the queue and encryption use this interface and never
 * the browser's database itself, so another one (SQLite, a native app) can replace it: write a new
 * implementation, make it pass `test/device/storeContract.ts`, and choose it in `openStore.ts`.
 */
export interface DeviceStore {
  read: (collection: DeviceCollection, owner: string, key: string) => Promise<unknown>;
  /** One owner's entries, or everybody's, in the order of their keys. */
  list: (collection: DeviceCollection, owner?: string) => Promise<DeviceEntry[]>;
  /** All of the changes are stored, or none of them. */
  write: (changes: DeviceWrite[]) => Promise<void>;
  /** Removes everything of one owner, in every collection. */
  forget: (owner: string) => Promise<void>;
  close: () => void;
}

/**
 * `people` holds who can open this device, `answers` what was loaded from the server and `changes` what
 * still has to be sent. Everything but `people` is encrypted before it gets here.
 */
export const DEVICE_COLLECTIONS = ["people", "answers", "changes"] as const;
export type DeviceCollection = (typeof DEVICE_COLLECTIONS)[number];

export interface DeviceEntry {
  owner: string;
  key: string;
  /** Plain data, dates and bytes; no functions or class instances. */
  value: unknown;
}

export type DeviceWrite
  = { type: "put"; collection: DeviceCollection; entry: DeviceEntry }
    | { type: "remove"; collection: DeviceCollection; owner: string; key: string };
