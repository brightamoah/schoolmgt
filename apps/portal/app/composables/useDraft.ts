import type { DraftResponse, StoredDraft } from "@athena/contracts";

export type DraftStatus = "idle" | "saving" | "saved" | "failed";

type DraftValue = Exclude<StoredDraft["value"], null>;
/** `null` marks a draft that was used or thrown away, until the server has forgotten it too. */
type LocalDraft = { value: DraftValue | null; saved_at: number };

/** Long enough that typing is one save: Cloudflare's free plan allows 1,000 saves a day. */
const PAUSE_MS = 2500;
/** The server counts saves per minute. */
const BUSY_MS = 60_000;
/** Comparing a long form with its draft costs time, so it waits for a gap between keystrokes. */
const COMPARE_MS = 300;

/**
 * Keeps what someone types, so nothing is lost when a page is closed before saving. The draft is
 * written to this tab at once and to the server after a pause, is loaded with the page, and comes back
 * into the form when that is still empty. `read` returns null while there is nothing worth keeping.
 */
export function useDraft<T>({ name, read, restore, enabled = () => true }: {
  /** Which form and what it is for (school, term, class); null while that is not known. */
  name: () => string | null;
  read: () => T | null;
  restore: (value: T) => void;
  /** False while the form is closed. */
  enabled?: () => boolean;
}) {
  const { user } = useUserSession();
  const stored = shallowRef<T | null>(null);
  const status = ref<DraftStatus>("idle");
  const loadedName = ref<string | null>(null);

  let following = false;
  /** A form that was saved before its draft had loaded. */
  let discarded: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let comparing: ReturnType<typeof setTimeout> | undefined;
  let lastText = "";
  let waiting: { name: string; draft: LocalDraft } | null = null;
  let queue: Promise<void> = Promise.resolve();

  const localKey = (draftName: string) => `draft:${user.value?.id}:${draftName}`;

  function readLocal(draftName: string): LocalDraft | null {
    try {
      return JSON.parse(sessionStorage.getItem(localKey(draftName)) ?? "null") as LocalDraft | null;
    }
    catch {
      return null;
    }
  }

  function writeLocal(draftName: string, draft: LocalDraft) {
    try {
      sessionStorage.setItem(localKey(draftName), JSON.stringify(draft));
    }
    catch {
      // Storage is full or switched off; the server still has the draft.
    }
  }

  /** Sends the latest text. One at a time, so an older save never lands after a newer one. */
  function flush(leaving = false) {
    clearTimeout(timer);
    if (!waiting) return;
    const { name: draftName, draft } = waiting;
    waiting = null;
    const url = `/api/drafts/${encodeURIComponent(draftName)}`;
    const send = async () => {
      try {
        if (draft.value === null) await $fetch(url, { method: "DELETE", keepalive: leaving });
        else await $fetch(url, { method: "PUT", body: draft, keepalive: leaving });
        if (!waiting) {
          status.value = draft.value === null
            ? "idle"
            : "saved";
        }
      }
      catch (error) {
        if (waiting) return;
        // Saving too often: this tab has the draft, and the server gets it a little later.
        if ((error as { status?: number }).status === 429 && !leaving) {
          waiting = { name: draftName, draft };
          timer = setTimeout(flush, BUSY_MS);
          return;
        }
        status.value = "failed";
      }
    };
    // The page may be gone before an earlier save has answered.
    queue = leaving
      ? send()
      : queue.then(send);
  }

  function keep(value: T | null) {
    const draftName = loadedName.value;
    if (!draftName || (value === null && stored.value === null)) return;
    stored.value = value;
    const draft: LocalDraft = {
      value: value as DraftValue | null,
      saved_at: Date.now(),
    };
    writeLocal(draftName, draft);
    waiting = { name: draftName, draft };
    status.value = "saving";
    clearTimeout(timer);
    timer = setTimeout(flush, PAUSE_MS);
  }

  /** After saving the form, or when someone starts over. */
  function clear() {
    clearTimeout(comparing);
    comparing = undefined;
    if (stored.value !== null) {
      keep(null);
      flush();
      return;
    }
    // Saved before the draft had loaded: whatever is still on its way is out of date.
    const draftName = name();
    if (!draftName || loadedName.value === draftName || !user.value) return;
    discarded = draftName;
    const draft: LocalDraft = {
      value: null,
      saved_at: Date.now(),
    };
    writeLocal(draftName, draft);
    waiting = { name: draftName, draft };
    flush();
  }

  /** Keeps the form as it is now, when it differs from what was kept last. */
  function compare() {
    clearTimeout(comparing);
    comparing = undefined;
    if (!following) return;
    const value = read();
    const text = JSON.stringify(value);
    if (text === lastText) return;
    lastText = text;
    // A copy, so later typing does not change what is being saved.
    keep(JSON.parse(text) as T | null);
  }

  async function load(draftName: string) {
    const local = readLocal(draftName);
    const remote = await $fetch<DraftResponse>(`/api/drafts/${encodeURIComponent(draftName)}`)
      .then(result => result.data)
      .catch(() => null);
    if (name() !== draftName) return;
    if (discarded === draftName) {
      discarded = null;
      loadedName.value = draftName;
      return;
    }
    const newest = local && local.saved_at >= (remote?.saved_at ?? 0)
      ? local
      : remote;
    stored.value = (newest?.value ?? null) as T | null;
    status.value = stored.value === null
      ? "idle"
      : "saved";
    loadedName.value = draftName;
  }

  onMounted(() => {
    // Drafts belong to a person, so nothing loads before the session is known.
    watch(() => (user.value
      ? name()
      : null), (draftName) => {
      compare();
      flush();
      following = false;
      loadedName.value = null;
      stored.value = null;
      if (draftName) void load(draftName);
    }, { immediate: true });

    watch([enabled, loadedName], async ([open, draftName]) => {
      following = false;
      if (!open || !draftName) return;
      // The form empties itself when it opens.
      await nextTick();
      if (stored.value !== null && read() === null) restore(stored.value);
      await nextTick();
      lastText = JSON.stringify(read());
      following = enabled() && loadedName.value === draftName;
    }, { immediate: true });

    watch(read, () => {
      if (!following) return;
      clearTimeout(comparing);
      comparing = setTimeout(compare, COMPARE_MS);
    }, { flush: "post", deep: true });

    window.addEventListener("pagehide", leave);
  });
  function leave() {
    if (comparing) compare();
    flush(true);
  }
  onBeforeUnmount(() => {
    window.removeEventListener("pagehide", leave);
    if (comparing) compare();
    flush();
  });

  return {
    /** What is kept, also while the form is closed. */
    stored: computed<T | null>(() => stored.value),
    status: readonly(status),
    clear,
  };
}
