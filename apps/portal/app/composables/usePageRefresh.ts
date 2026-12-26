import type { RefreshTimes } from "~/utils/refreshCooldown";

/**
 * Reloads the data of the current page, at most once every two minutes per page. The end of the
 * wait is kept in a cookie, so it survives a hard refresh and the server already renders the button
 * as inactive.
 */
export function usePageRefresh() {
  const nuxtApp = useNuxtApp();
  const route = useRoute();
  const { t } = useI18n();
  const confirm = useConfirm();
  const hasUnsavedChanges = useHasUnsavedChanges();

  // A session cookie: each entry carries its own end time, and finished ones are dropped on write.
  const cookie = useCookie<RefreshTimes | null>("athena-refresh", { sameSite: "lax" });
  const times = computed<RefreshTimes>(() => cookie.value ?? {});
  // Shared with the browser so the first render matches the server's.
  const now = useState<number>("refresh-now", () => Date.now());
  const refreshing = ref<boolean>(false);

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    now.value = Date.now();
    timer = setInterval(() => {
      now.value = Date.now();
    }, 1000);
  });
  onBeforeUnmount(() => clearInterval(timer));

  const remaining = computed<number>(() => refreshRemaining(times.value, route.path, now.value));

  async function refreshPage() {
    if (refreshing.value || remaining.value > 0) return;

    if (hasUnsavedChanges.value) {
      const confirmed = await confirm({
        type: "warning",
        title: t("common.unsaved.title"),
        description: t("common.unsaved.description"),
        confirmLabel: t("common.unsaved.confirm"),
      });
      if (!confirmed) return;
    }

    now.value = Date.now();
    cookie.value = startRefreshCooldown(times.value, route.path, now.value);
    refreshing.value = true;
    try {
      // Only what this page has asked for: requests still waiting for a choice are left alone.
      const { data, _errors: errors } = nuxtApp.payload;
      const keys = new Set([
        ...Object.keys(data),
        ...Object.keys(errors),
      ]
        .filter(key => data[key] !== undefined || errors[key]));
      await refreshNuxtData([...keys]);
    }
    finally {
      refreshing.value = false;
    }
  }

  return { refreshing, remaining, refreshPage };
}
