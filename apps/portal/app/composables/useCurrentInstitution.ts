import type { Institution, InstitutionListResponse } from "@athena/contracts";

/**
 * The school the signed-in user is working on. People with several schools pick one in the header;
 * the choice is kept in a cookie and checked by the server on every academic request.
 */
export function useCurrentInstitution() {
  const selectedId = useCookie<string | null>("athena_institution", {
    default: () => null,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  const { data, status, error, refresh } = useCachedFetch<InstitutionListResponse>("/api/institutions", {
    key: "institutions",
    dedupe: "defer",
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

  // ── All schools together, for tenant administrators on the dashboard ──
  const { user } = useUserSession();
  const allChosen = useCookie<boolean>("athena_all_schools", {
    default: () => false,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  const canSeeAll = computed<boolean>(() => user.value?.role === "tenant_admin" && institutions.value.length > 1);
  /** The dashboard shows all schools together. Every other page still works on one school. */
  const showsAll = computed<boolean>(() => canSeeAll.value && allChosen.value);

  function select(id: string): void {
    selectedId.value = id;
    allChosen.value = false;
  }

  function selectAll(): void {
    allChosen.value = true;
  }

  return {
    institutions,
    current,
    loading,
    error,
    refresh,
    select,
    canSeeAll,
    showsAll,
    selectAll,
  };
}
