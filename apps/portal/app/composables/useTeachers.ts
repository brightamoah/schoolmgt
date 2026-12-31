import type { StaffOption, Teacher } from "@athena/contracts";

/** The people who teach at a school, with their names. Everybody else on the staff is left out. */
export function useTeachers(institutionId: () => string | undefined, options: { immediate?: boolean } = {}) {
  const { immediate = true } = options;

  const { data: staffData, status: staffStatus } = useCachedFetch<{ data: StaffOption[] }>("/api/academics/staff", {
    key: "academic-staff",
    immediate,
  });

  const {
    data,
    status,
    error,
    refresh,
  } = useCachedFetch<{ data: Teacher[] }>("/api/academics/teachers", {
    key: () => `academic-teachers-${institutionId()}`,
    query: {
      institution_id: computed(institutionId),
    },
    immediate,
  });

  /** Everybody on the staff of all schools, for names. */
  const staff = computed<StaffOption[]>(() => staffData.value?.data ?? []);

  /** Staff who can open this school, for choosing somebody new. */
  const colleagues = computed<StaffOption[]>(() => staff.value.filter(({ institution_ids: schools }) =>
    schools === null || schools.includes(institutionId() ?? "")));
  const subjects = computed<Map<string, Set<string>>>(() =>
    new Map((data.value?.data ?? []).map(teacher => [
      teacher.user_id,
      new Set(teacher.course_ids),
    ])));

  /** Active staff on the list of teachers, by name. */
  const teachers = computed<StaffOption[]>(() => staff.value.filter(person => subjects.value.has(person.user_id)));
  const loading = computed<boolean>(() =>
    (status.value === "pending" && !data.value) || (staffStatus.value === "pending" && !staffData.value));

  return {
    data,
    staff,
    colleagues,
    teachers,
    subjects,
    loading,
    error,
    refresh,
  };
}
