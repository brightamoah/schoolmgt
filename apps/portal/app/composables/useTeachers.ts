import type { StaffOption, Teacher } from "@athena/contracts";

/** The people who teach at a school, with their names. Everybody else on the staff is left out. */
export function useTeachers(institutionId: () => string | undefined, options: { immediate?: boolean } = {}) {
  const { immediate = true } = options;
  const { data: staffData, status: staffStatus } = useCachedFetch<{ data: StaffOption[] }>("/api/academics/staff", {
    key: "academic-staff",
    immediate,
  });
  const { data, status, error, refresh } = useCachedFetch<{ data: Teacher[] }>("/api/academics/teachers", {
    key: () => `academic-teachers-${institutionId()}`,
    query: {
      institution_id: computed(institutionId),
    },
    immediate,
  });

  const staff = computed<StaffOption[]>(() => staffData.value?.data ?? []);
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
    teachers,
    subjects,
    loading,
    error,
    refresh,
  };
}
