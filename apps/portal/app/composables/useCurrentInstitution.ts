import type { Institution, InstitutionListResponse } from "@athena/contracts";

/**
 * The school the signed-in user is working on. Multi-school tenants pick one with the switcher;
 * the choice is kept in a cookie and checked by the server on every academic request.
 */
export function useCurrentInstitution() {
  const selectedId = useCookie<string | null>("athena_institution", {
    default: () => null,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  const { data, status, error, refresh } = useFetch<InstitutionListResponse>("/api/institutions", {
    method: "GET",
    key: "institutions",
    lazy: true,
    dedupe: "defer",
    getCachedData: getCachedFetchData,
  });

  const institutions = computed<Institution[]>(() => data.value?.data ?? []);

  const current = computed<Institution | null>(() => {
    const list = institutions.value;
    return list.find(item => item.id === selectedId.value)
      ?? list.find(item => item.status === "active")
      ?? list[0]
      ?? null;
  });

  const loading = computed<boolean>(() => status.value === "pending" && !data.value);

  function select(id: string): void {
    selectedId.value = id;
  }

  return {
    institutions,
    current,
    loading,
    error,
    refresh,
    select,
  };
}
