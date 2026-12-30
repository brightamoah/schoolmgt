import type { DeviceStore } from "./store";

/** Offline use ends after this many days without contact with the server. */
export const OFFLINE_LIMIT_DAYS = 7;
export const PIN_LENGTH = 6;
const PIN_ROUNDS = 600_000;
/** Wrong PINs before every next try has to wait. */
const FREE_TRIES = 5;
const DAY_MS = 86_400_000;

export interface Sealed {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

/** Who can open this device. Only the name is readable without a key. */
export interface DevicePerson {
  id: string;
  name: string;
  /** The key of this person's data, locked with a key that only the server can give. */
  byServer: Sealed;
  /** The same key, locked with their PIN. */
  byPin: { salt: Uint8Array<ArrayBuffer>; rounds: number; key: Sealed } | null;
  /** Who they are and what they may do, for pages that open without internet. */
  profile: Sealed;
  lastContact: number;
  /** The same time, encrypted: the one above can be changed with the browser's tools. */
  contact?: Sealed;
  wrongPins: number;
  tryAgainAt: number;
}

/** Encrypts and opens the data of one person. Exists only while the page is open. */
export interface Vault {
  owner: string;
  seal: (value: unknown, label: string) => Promise<Sealed>;
  open: <T>(sealed: Sealed, label: string) => Promise<T>;
  /** Locks this vault's own key with another key. */
  lockWith: (key: CryptoKey) => Promise<Sealed>;
}

interface SignedIn<P> {
  id: string;
  name: string;
  profile: P;
  serverKey: string;
  now?: number;
}

export type UnlockProblem = "wrong" | "wait" | "expired" | "missing";
export type Unlocked<P> = { ok: true; vault: Vault; profile: P } | { ok: false; problem: UnlockProblem; waitUntil?: number };

export async function findPerson(store: DeviceStore, id: string): Promise<DevicePerson | null> {
  return (await store.read("people", id, "person") as DevicePerson | undefined) ?? null;
}

export async function listPeople(store: DeviceStore): Promise<DevicePerson[]> {
  return (await store.list("people")).map(entry => entry.value as DevicePerson);
}

function savePerson(store: DeviceStore, person: DevicePerson): Promise<void> {
  return store.write([
    {
      type: "put",
      collection: "people",
      entry: { owner: person.id, key: "person", value: person },
    },
  ]);
}

/**
 * Opens the data of somebody who is signed in, or starts it on a new device. Null when it was locked by an
 * older server key: only the PIN opens it then. `previousKey` is there while the school's server changes
 * its secret, so nobody loses what was not sent yet.
 */
export async function openSignedIn<P>(
  store: DeviceStore,
  { id, name, profile, serverKey, previousKey = null, now = Date.now() }: SignedIn<P> & { previousKey?: string | null },
): Promise<Vault | null> {
  const lock = await importKey(bytesFromBase64(serverKey));
  const known = await findPerson(store, id);
  let vault: Vault | null = null;
  if (known) {
    vault = await openKey(id, known.byServer, lock);
    if (!vault && previousKey) vault = await openKey(id, known.byServer, await importKey(bytesFromBase64(previousKey)));
    if (!vault && known.byPin) return null;
    // Nobody can open it any more, so nothing is lost by starting again.
    if (!vault) await store.forget(id);
  }
  vault ??= await createVault(id, await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]));
  await renewContact(store, vault, { id, name, profile, serverKey, now });
  return vault;
}

/** Notes that the server was reached, and locks the data with the key it gives now. */
export async function renewContact<P>(
  store: DeviceStore,
  vault: Vault,
  { id, name, profile, serverKey, now = Date.now() }: SignedIn<P>,
): Promise<void> {
  await savePerson(store, {
    id,
    name,
    byServer: await vault.lockWith(await importKey(bytesFromBase64(serverKey))),
    byPin: (await findPerson(store, id))?.byPin ?? null,
    profile: await vault.seal(profile, "profile"),
    lastContact: now,
    contact: await vault.seal(now, "contact"),
    wrongPins: 0,
    tryAgainAt: 0,
  });
}

export async function setPin(store: DeviceStore, vault: Vault, pin: string): Promise<void> {
  const person = await findPerson(store, vault.owner);
  if (!person) return;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await savePerson(store, {
    ...person,
    byPin: {
      salt,
      rounds: PIN_ROUNDS,
      key: await vault.lockWith(await keyFromPin(pin, salt, PIN_ROUNDS)),
    },
    wrongPins: 0,
    tryAgainAt: 0,
  });
}

export async function removePin(store: DeviceStore, owner: string): Promise<void> {
  const person = await findPerson(store, owner);
  if (person) await savePerson(store, { ...person, byPin: null });
}

export async function openWithPin<P>(
  store: DeviceStore,
  id: string,
  pin: string,
  now: number = Date.now(),
): Promise<Unlocked<P>> {
  const person = await findPerson(store, id);
  if (!person?.byPin) return { ok: false, problem: "missing" };
  // A clock that was set back does not make the time longer.
  const expired = (contact: number) => Math.abs(now - contact) > OFFLINE_LIMIT_DAYS * DAY_MS;
  if (expired(person.lastContact)) return { ok: false, problem: "expired" };
  if (now < person.tryAgainAt) return { ok: false, problem: "wait", waitUntil: person.tryAgainAt };

  const { salt, rounds, key } = person.byPin;
  const vault = await openKey(id, key, await keyFromPin(pin, salt, rounds));
  if (!vault) {
    const wrongPins = person.wrongPins + 1;
    const waits = Math.max(0, wrongPins - FREE_TRIES + 1);
    const tryAgainAt = waits > 0
      ? now + Math.min(2 ** waits * 15_000, 3_600_000)
      : 0;
    await savePerson(store, { ...person, wrongPins, tryAgainAt });
    return tryAgainAt
      ? { ok: false, problem: "wait", waitUntil: tryAgainAt }
      : { ok: false, problem: "wrong" };
  }
  if (person.contact && expired(await vault.open<number>(person.contact, "contact"))) return { ok: false, problem: "expired" };
  await savePerson(store, { ...person, wrongPins: 0, tryAgainAt: 0 });
  return { ok: true, vault, profile: await vault.open<P>(person.profile, "profile") };
}

function createVault(owner: string, key: CryptoKey): Vault {
  // The label ties each piece to its place, so stored pieces cannot be swapped.
  const context = (label: string) => new TextEncoder().encode(`${owner}:${label}`);
  return {
    owner,
    seal: (value, label) => encrypt(key, new TextEncoder().encode(JSON.stringify(value)), context(label)),
    async open<T>(sealed: Sealed, label: string) {
      return JSON.parse(new TextDecoder().decode(await decrypt(key, sealed, context(label)))) as T;
    },
    async lockWith(lock) {
      return encrypt(lock, new Uint8Array(await crypto.subtle.exportKey("raw", key)), context("key"));
    },
  };
}

async function openKey(owner: string, locked: Sealed, lock: CryptoKey): Promise<Vault | null> {
  try {
    const raw = await decrypt(lock, locked, new TextEncoder().encode(`${owner}:key`));
    return createVault(owner, await crypto.subtle.importKey("raw", raw, "AES-GCM", true, ["encrypt", "decrypt"]));
  }
  catch {
    return null;
  }
}

async function encrypt(key: CryptoKey, data: Uint8Array<ArrayBuffer>, additionalData: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv, data: await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData }, key, data) };
}

function decrypt(key: CryptoKey, { iv, data }: Sealed, additionalData: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData }, key, data);
}

function importKey(raw: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function keyFromPin(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations,
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function bytesFromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), character => character.charCodeAt(0));
}
