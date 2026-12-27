import type { StoredDraft } from "@athena/contracts";
import type { RequestEvent } from "nuxt/server";
import { saveDraftRequestSchema } from "@athena/contracts";
import { useStorage } from "nitro/storage";
import { createError } from "nuxt/server";

/** The part of a Cloudflare KV namespace that drafts use. */
type DraftStore = {
  get: (key: string, type: "json") => Promise<unknown>;
  put: (key: string, value: string, options: { expirationTtl: number }) => Promise<void>;
  delete: (key: string) => Promise<void>;
};

/** Forgotten drafts disappear by themselves. */
const DRAFT_TTL_SECONDS = 60 * 60 * 24 * 30;

/** `pnpm dev` runs in Node, which has no KV: drafts are files in `.data/drafts` there. */
function localStore(): DraftStore {
  const files = useStorage("drafts");
  return {
    get: key => files.getItem(key),
    put: (key, value) => files.setItem(key, value),
    delete: key => files.removeItem(key),
  };
}

function draftStore(event: RequestEvent): DraftStore {
  const binding = getCloudflareEnv(event)?.["DRAFTS"];
  if (binding && typeof binding === "object" && "put" in binding) return binding as DraftStore;
  if (import.meta.dev) return localStore();
  throw createError({
    status: 503,
    statusText: "DRAFTS_UNAVAILABLE",
    message: "Drafts cannot be kept right now.",
  });
}

/** Everyone has their own drafts: the school and person come from the session, never from the address. */
async function draftKey(event: RequestEvent, name: string): Promise<string> {
  const session = await requireAuthenticatedSession(event);
  return `drafts:${session.tenant.id}:${session.user.id}:${name}`;
}

export async function readDraft(event: RequestEvent, name: string): Promise<StoredDraft | null> {
  const key = await draftKey(event, name);
  const draft = saveDraftRequestSchema.safeParse(await draftStore(event).get(key, "json"));
  return draft.success
    ? draft.data
    : null;
}

export async function writeDraft(event: RequestEvent, name: string, draft: StoredDraft): Promise<void> {
  const key = await draftKey(event, name);
  await draftStore(event).put(key, JSON.stringify(draft), { expirationTtl: DRAFT_TTL_SECONDS });
}

export async function removeDraft(event: RequestEvent, name: string): Promise<void> {
  const key = await draftKey(event, name);
  await draftStore(event).delete(key);
}
