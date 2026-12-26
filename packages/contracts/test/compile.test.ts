import { describe, expect, it } from "vitest";
import {
  compiled,
  importLearnersRequestSchema,
  learnerExportResponseSchema,
  learnerListResponseSchema,
  loginRequestSchema,
} from "../src";
import * as contracts from "../src";

type Internals = { _zod: { run: { __originalRun?: unknown }; bag: { fallbackRun?: unknown } } };
const isCompiled = (schema: unknown) => (schema as Internals)._zod.bag.fallbackRun !== undefined;

describe("compiled schemas", () => {
  it("compiles every schema on first use", () => {
    expect(loginRequestSchema.safeParse({}).success).toBe(false);
    expect(isCompiled(loginRequestSchema)).toBe(true);
  });

  it("really compiles the ones for long lists, before they are used", () => {
    for (const schema of [learnerListResponseSchema, learnerExportResponseSchema, importLearnersRequestSchema]) {
      expect(isCompiled(schema)).toBe(true);
    }
    expect(typeof compiled).toBe("function");
  });

  it("answers the same as the ordinary parser for wrong input", () => {
    const wrong: unknown[] = [
      undefined,
      null,
      1,
      "x",
      [],
      {},
      {
        data: [{}],
      },
      {
        institution_id: "x",
        rows: [{}],
      },
    ];
    for (const [name, schema] of Object.entries(contracts)) {
      if (!schema || typeof schema !== "object" || !("_zod" in schema)) continue;
      const { run } = (schema as unknown as Internals)._zod;
      for (const value of wrong) {
        const fast = (schema as unknown as typeof loginRequestSchema).safeParse(value);
        const slow = run.__originalRun as (payload: object, ctx: object) => { issues: unknown[] };
        if (slow) expect([name, fast.success]).toEqual([name, slow({ value, issues: [] }, { async: false }).issues.length === 0]);
      }
    }
  });
});
