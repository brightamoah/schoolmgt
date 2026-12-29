import type { AcademicYear, AcademicYearListResponse, ClassGroup, House, HouseListResponse } from "@athena/contracts";

/** The years, classes and houses a learner file refers to. */
export function useLearnerSetup() {
  const { current, loading: schoolLoading, error: schoolError, refresh: refreshSchools } = useCurrentInstitution();
  const institutionId = computed(() => current.value?.id);
  const options = {
    immediate: Boolean(institutionId.value),
  } as const;

  const { data: yearData, error: yearError, refresh: refreshYears } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
    key: () => `academic-years-${institutionId.value}`,
    query: { institution_id: institutionId },
    ...options,
  });
  const { data: classData, error: classError, refresh: refreshClasses } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
    key: () => `academic-classes-${institutionId.value}-all`,
    query: { institution_id: institutionId },
    ...options,
  });
  const { data: houseData, error: houseError, refresh: refreshHouses } = useCachedFetch<HouseListResponse>("/api/learners/houses", {
    key: () => `learner-houses-${institutionId.value}`,
    query: { institution_id: institutionId },
    ...options,
  });
  useWhenSchoolKnown(institutionId, [refreshYears, refreshClasses, refreshHouses]);

  const error = computed(() => schoolError.value || yearError.value || classError.value || houseError.value);
  const loading = computed<boolean>(() =>
    schoolLoading.value || (Boolean(current.value) && !error.value && [yearData, classData, houseData].some(item => !item.value)));

  async function refresh() {
    await Promise.all([
      refreshSchools(),
      refreshYears(),
      refreshClasses(),
      refreshHouses(),
    ]);
  }

  const openYears = computed<AcademicYear[]>(() => (yearData.value?.data ?? []).filter(year => year.status !== "closed"));
  const chosenYearId = ref<string | undefined>();
  const yearId = computed<string | undefined>({
    get: () => openYears.value.some(year => year.id === chosenYearId.value)
      ? chosenYearId.value
      : (openYears.value.find(year => year.status === "active") ?? openYears.value.at(-1))?.id,
    set: (value) => {
      chosenYearId.value = value;
    },
  });
  /** Classes learners can join in the chosen year. */
  const classes = computed<ClassGroup[]>(() =>
    (classData.value?.data ?? []).filter(item => item.academic_year_id === yearId.value && item.status === "active"));
  const houses = computed<House[]>(() => (houseData.value?.data ?? []).filter(house => house.is_active));

  return {
    current,
    institutionId,
    openYears,
    yearId,
    classes,
    houses,
    loading,
    error,
    refresh,
  };
}
