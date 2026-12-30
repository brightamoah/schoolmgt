import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { findPerson, openSignedIn, openWithPin, removePin, renewContact, setPin } from "../../app/lib/device/vault";

const AMA = "0190f2b4-7c1a-7d3e-8f00-000000000001";
const key = (fill: number) => btoa(String.fromCharCode(...new Uint8Array(32).fill(fill)));
const DAY = 86_400_000;

async function device({ pin = "" } = {}) {
  const store = createMemoryStore();
  const now = Date.now();
  const signIn = (serverKey = key(1), at = now) => openSignedIn(store, {
    id: AMA,
    name: "Ama",
    profile: { role: "teacher" },
    serverKey,
    now: at,
  });
  const vault = (await signIn())!;
  if (pin) await setPin(store, vault, pin);
  return { store, vault, signIn, now };
}

describe("vault", () => {
  it("opens the same data on the next sign-in, without a PIN", async () => {
    const { vault, signIn } = await device();
    const sealed = await vault.seal({ note: "secret" }, "answers:1");
    expect(await (await signIn())!.open(sealed, "answers:1")).toEqual({ note: "secret" });
  });

  it("never stores readable data, and refuses a piece in another place", async () => {
    const { store, vault } = await device();
    const sealed = await vault.seal("Kofi Mensah", "answers:1");
    expect(new TextDecoder().decode(sealed.data)).not.toContain("Kofi");
    await expect(vault.open(sealed, "answers:2")).rejects.toThrow();
    expect(JSON.stringify(await findPerson(store, AMA))).not.toContain("teacher");
  });

  it("opens with the right PIN only", async () => {
    const { store, vault } = await device({ pin: "204816" });
    const sealed = await vault.seal(7, "x");
    expect(await openWithPin(store, AMA, "111111")).toEqual({ ok: false, problem: "wrong" });
    const opened = await openWithPin(store, AMA, "204816");
    expect(opened).toMatchObject({
      ok: true,
      profile: { role: "teacher" },
    });
    expect(opened.ok && await opened.vault.open(sealed, "x")).toBe(7);
  });

  it("makes people wait after five wrong PINs, also with the right one", async () => {
    const { store, now } = await device({ pin: "204816" });
    for (let i = 0; i < 4; i++) expect(await openWithPin(store, AMA, "000000", now)).toMatchObject({ problem: "wrong" });
    expect(await openWithPin(store, AMA, "000000", now)).toMatchObject({ problem: "wait" });
    expect(await openWithPin(store, AMA, "204816", now + 1000)).toMatchObject({ problem: "wait" });
    expect(await openWithPin(store, AMA, "204816", now + 60_000)).toMatchObject({ ok: true });
  });

  it("keeps the data when the server's secret was changed and the old one is still known", async () => {
    const { store, vault } = await device();
    const sealed = await vault.seal(7, "x");
    const opened = await openSignedIn(store, {
      id: AMA,
      name: "Ama",
      profile: {},
      serverKey: key(2),
      previousKey: key(1),
    });
    expect(await opened!.open(sealed, "x")).toBe(7);
  });

  it("opens without the PIN again once the new secret is known", async () => {
    const { store, signIn } = await device({ pin: "204816" });
    expect(await signIn(key(2))).toBeNull();
    const opened = await openWithPin(store, AMA, "204816");
    if (!opened.ok) throw new Error("locked");
    await renewContact(store, opened.vault, {
      id: AMA,
      name: "Ama",
      profile: {},
      serverKey: key(2),
    });
    expect(await signIn(key(2))).not.toBeNull();
    expect(await openWithPin(store, AMA, "204816")).toMatchObject({ ok: true });
  });

  it("does not believe a changed date of the last contact", async () => {
    const { store, now } = await device({ pin: "204816" });
    const later = now + 8 * DAY;
    const person = (await findPerson(store, AMA))!;
    await store.write([
      {
        type: "put",
        collection: "people",
        entry: {
          owner: AMA,
          key: "person",
          value: { ...person, lastContact: later },
        },
      },
    ]);
    expect(await openWithPin(store, AMA, "204816", later)).toMatchObject({ problem: "expired" });
  });

  it("stops after seven days without contact, also when the clock is set back", async () => {
    const { store, now, signIn } = await device({ pin: "204816" });
    expect(await openWithPin(store, AMA, "204816", now + 6 * DAY)).toMatchObject({ ok: true });
    expect(await openWithPin(store, AMA, "204816", now + 8 * DAY)).toMatchObject({ problem: "expired" });
    expect(await openWithPin(store, AMA, "204816", now - 8 * DAY)).toMatchObject({ problem: "expired" });
    await signIn(key(1), now + 8 * DAY);
    expect(await openWithPin(store, AMA, "204816", now + 9 * DAY)).toMatchObject({ ok: true });
  });

  it("keeps the data for the PIN when the server's key changed", async () => {
    const { store, signIn, vault } = await device({ pin: "204816" });
    expect(await signIn(key(2))).toBeNull();
    expect(await openWithPin(store, AMA, "204816")).toMatchObject({ ok: true });
    await removePin(store, AMA);
    // Without a PIN nobody can open the old data, so the device starts again.
    const fresh = await signIn(key(2));
    await expect(fresh!.open(await vault.seal(1, "x"), "x")).rejects.toThrow();
  });
});
