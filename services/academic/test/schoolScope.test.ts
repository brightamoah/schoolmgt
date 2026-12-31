import * as schema from "@athena/database";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

const tables = Object.values(schema).flatMap((value: unknown) => is(value, PgTable)
  ? [
      getTableConfig(value),
    ]
  : []);
const nameOf = (table: (typeof tables)[number]) => `${table.schema}.${table.name}`;

/** Tables that name a learner or a school in their columns. */
const owned = tables.filter(table => table.columns.some(column =>
  ["institution_id", "institution_ids", "learner_id"].includes(column.name)));

describe("schools are kept apart", () => {
  it("finds the tables", () => {
    expect(owned.length).toBeGreaterThan(40);
  });

  it("hides every table of a school or a learner from other schools", () => {
    expect(owned
      .filter(table => !table.policies.some(policy => policy.name === "school_scope" && policy.as === "restrictive"))
      .map(nameOf)).toEqual([]);
  });

  it("only ever restricts what the tenant policy shows", () => {
    expect(owned
      .filter(table => !table.policies.some(policy => policy.name === "tenant_isolation" && policy.as !== "restrictive"))
      .map(nameOf)).toEqual([]);
  });
});
