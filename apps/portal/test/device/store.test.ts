import { describe, it } from "vitest";
import { createMemoryStore } from "../../app/lib/device/memoryStore";
import { storeContract } from "./storeContract";

// The IndexedDB store runs the same list in a real browser: Node has no IndexedDB.
describe("memory store", () => {
  for (const [name, check] of Object.entries(storeContract)) {
    it(name, () => check(createMemoryStore()));
  }
});
