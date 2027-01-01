import type { Operator, Permission, ServerToastKind, TenantSummary } from "@athena/contracts";

type PortalContext = {
  tenant?: TenantSummary;
  /** The system's own address, which belongs to no school. */
  systemAddress?: boolean;
  /** The owner console's address; `systemAddress` is true as well. */
  console?: boolean;
  /** Who is signed in to the owner console, checked for this request. */
  operator?: Operator & { sessionId: string };
  /** Why this address cannot be shown; the page renders it instead of answering with JSON. */
  addressError?: { status: number; statusText: string; message: string };
  /** Cloudflare bindings, passed on to the API calls a page makes while it renders. */
  cloudflareEnv?: Record<string, unknown>;
  /** The schools the signed-in person may work with; `null` for every school (`utils/schoolScope.ts`). */
  schools?: string[] | null;
  /** What the person may do in each school, when that differs (`utils/schoolScope.ts`). */
  schoolPermissions?: Record<string, Permission[]> | null;
  /** The school this request turned out to be about. */
  schoolHere?: string;
  /** Who made the request, for the audit log. */
  auditActor?: { id: string; name: string };
  /** The session belongs to somebody the school blocked (`utils/session.ts`). */
  accountBlocked?: boolean;
  /** The request only previewed a change, so there is nothing to record. */
  auditSkip?: boolean;
  /** What the audit log shows for a route that changed several entries at once. */
  auditLabel?: string;
  /** See `setToast`. */
  toast?: {
    variant: string | null;
    params?: Record<string, string | number | null | undefined>;
    kind?: ServerToastKind;
  };
};

/** Routes and utilities (`nuxt/server`). */
declare module "nuxt/schema" {
  interface RequestEventContext extends PortalContext {}
}

/** Middleware that wraps other handlers (`nitro`). */
declare module "nitro/h3" {
  interface H3EventContext extends PortalContext {}
}

export {};
