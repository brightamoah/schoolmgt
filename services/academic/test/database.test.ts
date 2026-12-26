import { resolveDatabase } from "@athena/database";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

describe("resolveDatabase on Workers", () => {
  it("returns a client that still accepts queries", async () => {
    // Nothing listens on port 1: a usable client tries to connect and is refused, while a client
    // that was already closed rejects with CONNECTION_ENDED without trying.
    const db = resolveDatabase({
      hyperdriveConnectionString: "postgres://user:password@127.0.0.1:1/none",
    });
    expect(db).not.toBeNull();

    const error: unknown = await db!.execute(sql`select 1`).then(() => null, (reason: unknown) => reason);
    const details = error instanceof Error
      ? `${error.message} ${String(error.cause)} ${JSON.stringify(error.cause)}`
      : "";

    expect(details).toContain("ECONNREFUSED");
    expect(details).not.toContain("CONNECTION_ENDED");
  });
});
