import type { SortingState } from "@tanstack/vue-table";
import type { MaybeRefOrGetter } from "vue";
import { UButton } from "#components";

interface ListResponse {
  data: object[];
  meta: { total: number; page: number; page_size: number };
}
type Row<R extends ListResponse> = R["data"][number];

/** Requests for one list at the same time. */
const PARALLEL = 3;

/**
 * A list for `<AppDataTable loaded>`. The server sends 200 rows at a time, the table shows 20 per page,
 * and the next 200 are loaded before someone reaches them. Search, sorting and paging work on the rows
 * in the browser. The server is asked again only for what the browser cannot know: a search while some
 * rows are not loaded yet, other filters, and rows that are out of date.
 */
export function usePagedList<R extends ListResponse>(url: string, options: {
  /** Start of the cache key. */
  name: string;
  /** Everything the server filters by, except the search. */
  filters: () => Record<string, string | undefined>;
  /** What the search box looks through; the same fields as the server's search. */
  searchIn?: (row: Row<R>) => (string | null | undefined)[];
  id: (row: Row<R>) => string;
  /** False while something the request needs, such as the school, is not known yet. */
  ready?: MaybeRefOrGetter<boolean>;
}) {
  const nuxtApp = useNuxtApp();
  const search = ref<string>("");
  const term = useDebounced(search);
  const page = ref<number>(1);
  const sorting = ref<SortingState>([]);
  /** The search the server is asked for; empty while the browser can answer by itself. */
  const asked = ref<string>("");
  const loadingMore = ref<boolean>(false);
  const ready = () => toValue(options.ready) ?? true;

  const filterKey = computed<string>(() => `${options.name}-${JSON.stringify(options.filters())}`);
  const key = computed<string>(() => `${filterKey.value}-${asked.value}`);
  const query = computed(() => ({
    ...options.filters(),
    search: asked.value || undefined,
    page: 1,
    page_size: LIST_CHUNK,
  }));

  const request = useFetch(url, {
    method: "GET",
    key,
    query,
    lazy: true,
    getCachedData: getCachedFetchData,
    immediate: ready(),
  });
  const data = request.data as Ref<R | undefined>;
  const { status, error, refresh } = request;
  if (!ready()) {
    const stop = watch(ready, (value) => {
      if (!value) return;
      stop();
      void refresh();
    });
  }

  /** The request `data` answers: while another one is on its way, the previous rows stay on screen. */
  const settledKey = ref<string>("");
  watch([key, status], () => {
    if (status.value === "success") settledKey.value = key.value;
  }, { immediate: true });

  /** Rows shown while a refreshed list, which starts with 200 rows again, catches up. */
  const kept = shallowRef<Row<R>[] | null>(null);
  const loaded = computed<Row<R>[]>(() => kept.value ?? data.value?.data ?? []);
  const needle = computed<string>(() => search.value.trim());
  const total = computed<number>(() => data.value?.meta.total ?? 0);
  const complete = computed<boolean>(() => hasAllRows(data.value?.data.length ?? 0, total.value));
  const settled = computed<boolean>(() => settledKey.value === key.value);

  /** The browser filters, unless the server already searched for exactly this. */
  const filtersHere = computed<boolean>(() =>
    Boolean(needle.value) && Boolean(options.searchIn) && !(settled.value && asked.value === needle.value));
  const rows = computed<Row<R>[]>(() => filtersHere.value
    ? loaded.value.filter(row => matchesSearch(options.searchIn!(row), needle.value))
    : loaded.value);
  const rowCount = computed<number>(() => filtersHere.value
    ? rows.value.length
    : total.value);

  const wanted = computed<number>(() => sorting.value.length > 0
    ? SORT_LIMIT
    : rowsWanted(page.value));
  function missing(): number[] {
    // While the browser filters there is nothing to load ahead: the server is about to be asked.
    if (!data.value || !settled.value || status.value !== "success" || filtersHere.value) return [];
    return missingChunks(data.value.data.length, wanted.value, total.value).slice(0, PARALLEL);
  }

  async function loadAhead() {
    if (import.meta.server || loadingMore.value) return;
    const from = key.value;
    let next = missing();
    if (next.length > 0) {
      loadingMore.value = true;
      try {
        while (next.length > 0 && key.value === from) {
          await loadChunks(next, from);
          next = missing();
        }
      }
      catch {
        // The page keeps its rows; turning a page or refreshing tries again.
      }
      loadingMore.value = false;
      // Another filter or search was chosen in the meantime.
      if (key.value !== from) return loadAhead();
    }
    kept.value = null;
  }

  async function loadChunks(numbers: number[], from: string) {
    const base = query.value;
    const have = chunksIn(data.value!.data.length);
    const chunks = await Promise.all(numbers.map(number =>
      $fetch<ListResponse>(url, {
        query: { ...base, page: number },
      })));
    // Refreshed or filtered in the meantime: these rows belong to a list that is gone.
    if (key.value !== from || !data.value || chunksIn(data.value.data.length) !== have) return;

    const last = chunks.at(-1)!;
    const all = appendRows(data.value.data, chunks.flatMap(chunk => chunk.data), options.id);
    const ended = last.data.length < LIST_CHUNK || all.length === data.value.data.length;
    const shown = {
      ...data.value,
      data: all,
      meta: {
        ...data.value.meta,
        total: ended ? all.length : last.meta.total,
      },
    };
    data.value = shown;
    // Kept for the next visit, together with the rows that were already there.
    nuxtApp.payload.data[from] = shown;
  }

  watch(data, (next, previous) => {
    const startedAgain = next && previous && settled.value
      && chunksIn(next.data.length) < chunksIn(previous.data.length)
      && !hasAllRows(next.data.length, next.meta.total);
    if (startedAgain && !kept.value) kept.value = previous.data;
  });
  watch([
    data,
    wanted,
    settled,
    status,
    filtersHere,
  ], () => void loadAhead());
  onMounted(loadAhead);

  /** Asks the server when the browser cannot know every match. */
  function searchServer() {
    const next = term.value.trim();
    if (!next || !options.searchIn) {
      asked.value = next;
      return;
    }
    if (!settled.value || (complete.value && next.startsWith(asked.value))) return;
    asked.value = next;
  }
  watch(term, (value) => {
    // Rows that are out of date are loaded again while the search already shows what it finds.
    if (value.trim() && freshness.stale(key.value)) refreshInBackground(nuxtApp, [key.value]);
    searchServer();
  });
  watch(settled, (value) => {
    if (value) searchServer();
  });
  watch(filterKey, () => {
    kept.value = null;
  });
  watch([needle, filterKey, sorting], () => {
    page.value = 1;
  });

  const sortable = computed<boolean>(() => total.value <= SORT_LIMIT);
  /** A header that sorts, or plain text for lists too long to sort in the browser. */
  function header(label: string) {
    return sortable.value
      ? createSortableHeader<Row<R>>(label, UButton, { size: "sm" })
      : label;
  }

  return {
    data,
    rows,
    /** Rows that match, for the table's pages. */
    total: rowCount,
    error,
    refresh,
    /** Nothing to show yet. */
    loading: computed<boolean>(() => !data.value && !error.value),
    /** More rows are on their way. */
    updating: computed<boolean>(() => status.value === "pending" || loadingMore.value
      || (needle.value !== asked.value && !complete.value)),
    search,
    /** The search after a pause in typing, for links and exports. */
    term,
    page,
    sorting,
    header,
  };
}
