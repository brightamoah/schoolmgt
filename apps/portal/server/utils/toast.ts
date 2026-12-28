import type { FailureParams, ServerToast, ServerToastKind } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { auditActionKey, CATALOG_CODE_RULE, failureParamsSchema, refusedInputSchema } from "@athena/contracts";
import { getCookie, getRequestHeader } from "nuxt/server";
import { apiErrors as enErrors, toasts as enToasts, recordUses as enUses } from "../../i18n/locales/en.json";
import { apiErrors as esErrors, toasts as esToasts, recordUses as esUses } from "../../i18n/locales/es.json";
import { apiErrors as frErrors, toasts as frToasts, recordUses as frUses } from "../../i18n/locales/fr.json";

type Text = { title: string; description: string };
type Params = Record<string, string | number | null | undefined>;

type Catalogue = {
  locale: string;
  done: Record<string, Text>;
  failed: Record<string, Text>;
  errors: Record<string, string>;
  uses: Record<string, string>;
};

const catalogues: Record<string, Catalogue> = {
  en: {
    locale: "en",
    done: enToasts.done,
    failed: enToasts.failed,
    errors: enErrors,
    uses: enUses,
  },
  fr: {
    locale: "fr",
    done: frToasts.done,
    failed: frToasts.failed,
    errors: frErrors,
    uses: frUses,
  },
  es: {
    locale: "es",
    done: esToasts.done,
    failed: esToasts.failed,
    errors: esErrors,
    uses: esUses,
  },
};

/** The language the person chose, else the browser's, else English. */
function catalogue(event: RequestEvent) {
  const browser = getRequestHeader(event, "accept-language")?.slice(0, 2).toLowerCase() ?? "";
  return catalogues[getCookie(event, "athena_locale") ?? ""] ?? catalogues[browser] ?? catalogues["en"]!;
}

/** Fills in `{name}`; null when a value is missing, so nobody reads a raw placeholder. */
function fill(text: string, params: Params): string | null {
  let complete = true;
  const filled = text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = params[key];
    if (value === null || value === undefined || value === "") complete = false;
    return String(value ?? "");
  });
  return complete
    ? filled
    : null;
}

/**
 * Says which message a route's answer gets when one route can do several things
 * (`toasts.done.<route>_<variant>`), and fills in its placeholders. `null` means no toast.
 */
export function setToast(
  event: RequestEvent,
  variant: string | null,
  options: { params?: Params; kind?: ServerToastKind } = {},
): void {
  event.context.toast = { variant, ...options };
}

/** The toast and the audit label for a route that creates one or more named entries at once. */
export function announceCreated(event: RequestEvent, items: { name: string }[]): void {
  const names = items.map(item => item.name);
  event.context.auditLabel = names.join(", ").slice(0, 200);
  setToast(event, names.length === 1
    ? "one"
    : "many", {
    params: { name: names[0], count: names.length },
  });
}

/** The same for invitations, some of which may have been refused. */
export function announceInvitations(event: RequestEvent, names: string[], refused: number): void {
  event.context.auditLabel = names.join(", ").slice(0, 200);
  if (names.length === 0) event.context.auditSkip = true;
  setToast(event, refused > 0
    ? names.length === 0
      ? "nobody"
      : "some"
    : names.length === 1
      ? "one"
      : "many", {
    params: { name: names[0], count: names.length, refused },
    kind: refused > 0
      ? "warning"
      : "success",
  });
}

const NOT_A_DELETION = new Set([
  "account_sessions_delete",
  "people_members_two_factor_delete",
]);

/** The toast for a change that succeeded; null when the route has no message. */
export function successToast(event: RequestEvent, routePattern: string, name: string | null): ServerToast | null {
  const chosen = event.context.toast;
  if (chosen?.variant === null) return null;

  const key = auditActionKey(event.req.method, routePattern);
  const { done } = catalogue(event);
  const text = done[chosen?.variant
    ? `${key}_${chosen.variant}`
    : key];
  if (!text) return null;

  const params = { name, ...chosen?.params };
  return {
    kind: chosen?.kind ?? (event.req.method === "DELETE" && !NOT_A_DELETION.has(key)
      ? "deleted"
      : "success"),
    title: fill(text.title, params) ?? done["fallback"]!.title,
    description: fill(text.description, params) ?? done["fallback"]!.description,
  };
}

function failure(method: string, status: number, code: string | undefined): string {
  if (status === 401 && code && /^(?:CONSOLE_)?SESSION_/.test(code)) return "signIn";
  if (status === 403) return "forbidden";
  if (status === 429) return "tooMany";
  if (status >= 500) return "server";
  if (method === "DELETE") return "delete";
  if (method === "GET" || method === "HEAD") return "load";
  return "save";
}

/** The details a service sent with its error, kept in the error's `data`. */
function failureParams(data: unknown): FailureParams {
  const result = failureParamsSchema.safeParse({ data });
  return result.success
    ? result.data.data.params
    : {};
}

/** Dates as `26/12/2026`, lists as "marks, fees and invoices". */
function readable({ locale, uses }: Catalogue, params: FailureParams): Params {
  const list = new Intl.ListFormat(locale);
  return Object.fromEntries(Object.entries(params).map(([key, value]) => {
    if (typeof value === "string") {
      return [
        key,
        /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? formatDay(value, locale)
          : value,
      ];
    }
    return [
      key,
      list.format(value.map(item => (key === "uses"
        ? uses[item] ?? uses["other"]!
        : item))),
    ];
  }));
}

/** The service's own code, or a clearer one for input that broke a rule people often meet. */
function failureCode(data: unknown, code: string | undefined): string | undefined {
  const refused = refusedInputSchema.safeParse(data);
  return refused.success && refused.data.issues.some(issue => issue.message === CATALOG_CODE_RULE)
    ? "CATALOG_CODE_INVALID"
    : code;
}

/** The toast for a request that failed: what did not happen, then the actual reason. */
export function failureToast(
  event: RequestEvent,
  status: number,
  statusText: string | undefined,
  data?: unknown,
): ServerToast {
  const code = failureCode(data, statusText);
  const chosen = catalogue(event);
  const { failed, errors } = chosen;
  const reason = code && errors[code];
  const text = failed[failure(event.req.method, status, code)]!;
  return {
    kind: "failed",
    title: text.title,
    description: (reason && fill(reason, readable(chosen, failureParams(data)))) || text.description,
  };
}
