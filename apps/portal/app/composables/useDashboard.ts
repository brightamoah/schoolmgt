import type { Dashboard, DashboardResponse } from "@athena/contracts";
import type { ComputedRef, InjectionKey } from "vue";

export interface DashboardState {
  data: ComputedRef<Dashboard | null>;
  /** True until the first response arrives (or fails). */
  loading: ComputedRef<boolean>;
  error: ComputedRef<boolean>;
  refresh: () => Promise<void>;
}

const DASHBOARD_KEY: InjectionKey<DashboardState> = Symbol("dashboard");

/**
 * Loads the whole dashboard with one request (`GET /api/dashboard`) and shares it with every
 * dashboard widget, so the page renders in one step instead of piece by piece.
 */
export function provideDashboard(): DashboardState {
  const { current } = useCurrentInstitution();
  const institutionId = computed<string | undefined>(() => current.value?.id);

  const { data, status, refresh } = useFetch<DashboardResponse>("/api/dashboard", {
    method: "GET",
    key: () => `dashboard-${institutionId.value ?? "default"}`,
    query: { institution_id: institutionId },
    lazy: true,
    getCachedData: getCachedFetchData,
  });

  const state: DashboardState = {
    data: computed<Dashboard | null>(() => data.value?.data ?? null),
    loading: computed<boolean>(() => !data.value && status.value !== "error"),
    error: computed<boolean>(() => status.value === "error"),
    refresh: () => refresh(),
  };

  provide(DASHBOARD_KEY, state);
  return state;
}

/** The dashboard data loaded by the page; widgets never fetch on their own. */
export function useDashboard(): DashboardState {
  const state = inject(DASHBOARD_KEY, null);
  if (!state) throw new Error("useDashboard() must be used inside the dashboard page.");
  return state;
}
