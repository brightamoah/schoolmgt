import type { MaybeRefOrGetter } from "vue";

interface CachedFetchOptions {
  /** The same data has the same key everywhere, and different filters have different keys. */
  key: MaybeRefOrGetter<string>;
  /** Reactive values as refs or `computed()`; a plain getter inside is sent as `undefined`. */
  query?: MaybeRefOrGetter<Record<string, unknown>>;
  /** False loads nothing until `refresh()`. */
  immediate?: boolean;
  /** False when the page itself calls `refresh()` after a filter changed. */
  watch?: false;
  server?: boolean;
  dedupe?: "cancel" | "defer";
  /** Changes without anybody saving something here, such as a queue: always asks again. */
  live?: boolean;
  /** For pages and searches of one list: the previous answer stays on screen while this stays the same. */
  keepWithin?: MaybeRefOrGetter<string>;
}

/**
 * `useFetch` for everything a page shows. `data` only ever holds the answer for the current key: after a
 * filter changed it is what was loaded for that filter before, or `undefined`, so that `status === "pending"
 * && !data` shows a skeleton. (Nuxt itself keeps the answer of the previous filter in `data`.) Everything
 * loaded is kept, and loaded again in the background once something was saved.
 */
export function useCachedFetch<T>(url: MaybeRefOrGetter<string>, options: CachedFetchOptions) {
  const nuxtApp = useNuxtApp();
  const {
    key,
    query,
    live = false,
    keepWithin,
    ...rest
  } = options;

  const request = useFetch(() => toValue(url), {
    method: "GET",
    ...rest,
    key: () => toValue(key),
    query: query as MaybeRef<Record<string, unknown>> | undefined,
    lazy: true,
    getCachedData: live
      ? getLiveFetchData
      : getCachedFetchData,
  });
  const received = request.data as Ref<T | undefined>;
  const { status, error, refresh, execute, clear } = request;

  const answered = computed<boolean>(() => toValue(key) in nuxtApp.payload.data);
  /** What the last answer was for: the previous page of a list may stay, another filter's rows may not. */
  const answeredFor = ref<string | undefined>();
  if (keepWithin !== undefined) {
    watch([
      answered,
      () => toValue(keepWithin),
    ], ([isAnswered, within]) => {
      if (isAnswered) answeredFor.value = within;
    }, { immediate: true, flush: "sync" });
  }

  const data = computed<T | undefined>({
    get: () => answered.value || (keepWithin !== undefined && answeredFor.value === toValue(keepWithin))
      ? received.value
      : undefined,
    set: (value) => {
      received.value = value;
      // What a save answered is also what the next page finds.
      nuxtApp.payload.data[toValue(key)] = value;
    },
  });

  if (import.meta.client) {
    trackRequest(key, () => ({
      url: toValue(url),
      query: plainQuery(toValue(query)),
    }));
  }

  return {
    data,
    status,
    error: error as Ref<Error | undefined>,
    refresh: refresh as () => Promise<void>,
    execute: execute as () => Promise<void>,
    clear,
  };
}

function plainQuery(query: Record<string, unknown> | undefined): Record<string, unknown> {
  return Object.fromEntries(Object.entries(query ?? {}).map(([name, value]) => [
    name,
    unref(value),
  ]));
}

/** Lets `updateRelated` load `key` again after its page was left. */
export function trackRequest(key: MaybeRefOrGetter<string>, request: () => CachedRequest) {
  let shown: string | undefined;
  watch(() => ({
    key: toValue(key),
    request: request(),
  }), (next) => {
    if (shown !== next.key) {
      if (shown !== undefined) showsData(shown, -1);
      showsData(next.key, 1);
      shown = next.key;
    }
    rememberRequest(next.key, next.request);
  }, { immediate: true });
  onScopeDispose(() => {
    if (shown !== undefined) showsData(shown, -1);
  });
}
