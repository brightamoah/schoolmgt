import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { auditActionKey, auditActionSchema, auditSkipped } from "@athena/contracts";
import { describe, expect, it } from "vitest";
import { toCsv } from "../app/utils/csv";
import en from "../i18n/locales/en.json";

const API = join(import.meta.dirname, "../server/api");

/** `fees/invoices/[id]/cancel.post.ts` → `POST /api/fees/invoices/:id/cancel`. */
const changingRoutes = (readdirSync(API, { recursive: true }) as string[])
  .map(file => file.replaceAll("\\", "/"))
  .flatMap((file) => {
    const match = /^(.+)\.(post|put|patch|delete)\.ts$/.exec(file);
    if (!match) return [];
    const path = match[1]!.replace(/(?:^|\/)index$/, "").replace(/\[(\w+)\]/g, ":$1");
    return [
      {
        file,
        key: auditActionKey(match[2]!.toUpperCase(), `/api/${path}`),
      },
    ];
  });

describe("routes", () => {
  it("has a handler in every file", () => {
    const files = (readdirSync(API, { recursive: true }) as string[]).filter(file => file.endsWith(".ts"));
    expect(files.filter(file => !readFileSync(join(API, file), "utf8").includes("export default"))).toEqual([]);
  });

  it("groups every API route under an OpenAPI tag", () => {
    const files = (readdirSync(API, { recursive: true }) as string[]).filter(file => file.endsWith(".ts"));
    const untagged = files.filter((file) => {
      const source = readFileSync(join(API, file), "utf8");
      return !/defineRouteMeta\s*\([\s\S]*?tags\s*:\s*\[[^\]]+\]/.test(source);
    });
    expect(untagged).toEqual([]);
  });
});

describe("audit coverage", () => {
  it("finds the routes", () => {
    expect(changingRoutes.length).toBeGreaterThan(80);
  });

  it("records or knowingly skips every route that changes something", () => {
    const actions = new Set<string>(auditActionSchema.options);
    expect(changingRoutes.filter(({ key }) => !actions.has(key) && !(key in auditSkipped))).toEqual([]);
  });

  it("names no action that nothing records", () => {
    const keys = new Set(changingRoutes.map(({ key }) => key));
    const elsewhere = new Set([
      "audit_export_get",
      "fees_invoices_export_get",
      "learners_cards_get",
      "learners_export_get",
      "auth_login_failed",
      "auth_login_paused",
      "auth_second_step_failed",
    ]);
    expect(auditActionSchema.options.filter(action => !keys.has(action) && !elsewhere.has(action))).toEqual([]);
  });

  it("has a label for every action", () => {
    expect(Object.keys(en.audit.actions).sort()).toEqual([...auditActionSchema.options].sort());
  });
});

describe("toasts", () => {
  /** Nobody waits for a toast here: the page changes, or shows the outcome itself. */
  const silent = new Set([
    "academics_levels_reorder_post",
    "admissions_applications_post",
    "audit_export_get",
    "auth_login_failed",
    "auth_login_paused",
    "auth_login_post",
    "auth_logout_post",
    "auth_reset_password_post",
    "auth_second_step_failed",
    "fees_invoices_export_get",
    "learners_cards_get",
    "learners_export_get",
    "learners_import_post",
  ]);
  const messages = Object.keys(en.toasts.done);

  it("has a message for every change, or is silent on purpose", () => {
    const missing = auditActionSchema.options.filter(action =>
      !silent.has(action) && !messages.some(key => key === action || key.startsWith(`${action}_`)));
    expect(missing).toEqual([]);
  });

  it("keeps no message that nothing sends", () => {
    const actions: string[] = [
      "fallback",
      ...auditActionSchema.options,
      // Changes in the owner console have their own log.
      ...Object.keys(auditSkipped).filter(key => key.startsWith("platform_")),
    ];
    expect(messages.filter(key => !actions.some(action => key === action || key.startsWith(`${action}_`)))).toEqual([]);
  });

  it("gives every toast a title and a short description", () => {
    for (const { title, description } of [
      ...Object.values(en.toasts.done),
      ...Object.values(en.toasts.failed),
    ]) {
      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThanOrEqual(40);
      expect(description.length).toBeGreaterThan(0);
      expect(description.length).toBeLessThanOrEqual(90);
    }
  });
});

describe("spreadsheet export", () => {
  it("quotes cells and defuses formulas", () => {
    expect(toCsv([
      ["a \"b\"", "=1+1", "@x", "plain, text"],
    ])).toBe("\"a \"\"b\"\"\",\"'=1+1\",\"'@x\",\"plain, text\"");
  });
});
