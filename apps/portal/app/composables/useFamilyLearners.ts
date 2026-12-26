import type { FamilyLearner } from "@athena/contracts";

/** Learners linked to the signed-in account. Staff can be parents too, so this is not tied to a role. */
export function useFamilyLearners() {
  const { loggedIn } = useUserSession();

  const { data, status, error, refresh } = useFetch<{ data: FamilyLearner[] }>("/api/family/learners", {
    method: "GET",
    key: "family-learners",
    lazy: true,
    server: false,
    immediate: loggedIn.value,
    dedupe: "defer",
    getCachedData: getCachedFetchData,
  });

  const learners = computed<FamilyLearner[]>(() => data.value?.data ?? []);
  const loading = computed<boolean>(() => !data.value && !error.value && status.value !== "success");

  return { learners, loading, error, refresh };
}
