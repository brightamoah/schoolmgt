import type { DraftResponse, StoredDraft } from "@athena/contracts";

export type DraftStatus = "idle" | "saving" | "saved" | "failed";

type DraftValue = Exclude<StoredDraft["value"], null>;
/** `null` marks a draft that was used or thrown away, until the server has forgotten it too. */
type LocalDraft = { value: DraftValue | null; saved_at: number };

/** Long enough that typing is one save: Cloudflare's free plan allows 1,000 saves a day. */
const PAUSE_MS = 2500;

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
  let timer: ReturnType<typeof setTimeout> | undefined;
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
      catch {
        if (!waiting) status.value = "failed";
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
    if (stored.value === null) return;
    keep(null);
    flush();
  }

  async function load(draftName: string) {
    const local = readLocal(draftName);
    const remote = await $fetch<DraftResponse>(`/api/drafts/${encodeURIComponent(draftName)}`)
      .then(result => result.data)
      .catch(() => null);
    if (name() !== draftName) return;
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
    watch(name, (draftName) => {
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
      following = enabled() && loadedName.value === draftName;
    }, { immediate: true });

    watch(() => JSON.stringify(read()), (text) => {
      if (following) keep(JSON.parse(text) as T | null);
    }, { flush: "post" });

    window.addEventListener("pagehide", leave);
  });
  function leave() {
    flush(true);
  }
  onBeforeUnmount(() => {
    window.removeEventListener("pagehide", leave);
    flush();
  });

  return {
    /** What is kept, also while the form is closed. */
    stored: computed<T | null>(() => stored.value),
    status: readonly(status),
    clear,
  };
}
