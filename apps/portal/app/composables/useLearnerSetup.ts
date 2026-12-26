import type { AcademicYear, AcademicYearListResponse, ClassGroup, House, HouseListResponse } from "@athena/contracts";

/** The years, classes and houses a learner file refers to. */
export function useLearnerSetup() {
  const { current, loading: schoolLoading, error: schoolError, refresh: refreshSchools } = useCurrentInstitution();
  const institutionId = computed(() => current.value?.id);
  const options = {
    lazy: true,
    getCachedData: getCachedFetchData,
    immediate: Boolean(institutionId.value),
  } as const;

  const { data: yearData, status: yearStatus, error: yearError, refresh: refreshYears } = useFetch<AcademicYearListResponse>("/api/academics/years", {
    method: "GET",
    key: () => `academic-years-${institutionId.value}`,
    query: { institution_id: institutionId },
    ...options,
  });
  const { data: classData, status: classStatus, error: classError, refresh: refreshClasses } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
    method: "GET",
    key: () => `academic-classes-${institutionId.value}-all`,
    query: { institution_id: institutionId },
    ...options,
  });
  const { data: houseData, status: houseStatus, error: houseError, refresh: refreshHouses } = useFetch<HouseListResponse>("/api/learners/houses", {
    method: "GET",
    key: () => `learner-houses-${institutionId.value}`,
    query: { institution_id: institutionId },
    ...options,
  });
  useWhenSchoolKnown(institutionId, [refreshYears, refreshClasses, refreshHouses]);

  const error = computed(() => schoolError.value || yearError.value || classError.value || houseError.value);
  const loading = computed<boolean>(() =>
    schoolLoading.value || (Boolean(current.value) && [yearStatus, classStatus, houseStatus].some(item => item.value === "pending" || item.value === "idle")));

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
