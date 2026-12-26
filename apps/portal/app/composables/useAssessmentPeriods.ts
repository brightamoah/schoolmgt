import type { AcademicPeriod, AcademicYear, AcademicYearListResponse, Institution } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { localDate } from "@athena/contracts";

/**
 * Terms (periods) of a school for assessment screens: every year's periods, newest year first,
 * with the term containing today as the default.
 */
export function useAssessmentPeriods(institution: () => Institution) {
  const { data, status, error, refresh } = useFetch<AcademicYearListResponse>("/api/academics/years", {
    method: "GET",
    key: () => `academic-years-${institution().id}`,
    query: {
      institution_id: computed(() => institution().id),
    },
    lazy: true,
    getCachedData: getCachedFetchData,
  });

  const years = computed<AcademicYear[]>(() =>
    [
      ...(data.value?.data ?? []),
    ].sort((a, b) => b.starts_on.localeCompare(a.starts_on)));
  const activeYear = computed<AcademicYear | undefined>(() =>
    years.value.find(year => year.status === "active") ?? years.value[0]);

  const items = computed<SelectMenuItem[]>(() =>
    years.value.flatMap(year =>
      [...year.periods]
        .sort((a, b) => a.sequence - b.sequence)
        .map(period => ({
          label: years.value.length > 1
            ? `${period.name} · ${year.name}`
            : period.name,
          value: period.id,
        }))));

  const defaultId = computed<string | undefined>(() => {
    const today = localDate(institution().timezone);
    const periods = [
      ...(activeYear.value?.periods ?? []),
    ].sort((a, b) => a.sequence - b.sequence);
    return (periods.find(period => period.starts_on <= today && period.ends_on >= today)
      ?? periods.filter(period => period.starts_on <= today).at(-1)
      ?? periods[0])?.id;
  });

  function find(id: string | undefined): { period: AcademicPeriod; year: AcademicYear } | null {
    for (const year of years.value) {
      const period = year.periods.find(item => item.id === id);
      if (period) return { period, year };
    }
    return null;
  }

  const loading = computed<boolean>(() => status.value === "pending" && !data.value);

  return {
    years,
    activeYear,
    items,
    defaultId,
    find,
    loading,
    error,
    refresh,
  };
}
