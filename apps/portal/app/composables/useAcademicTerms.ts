import type { GroupTerm, Institution, LevelTerm, SubjectTerm } from "@athena/contracts";

/**
 * The words the current school uses: "Class 3 · Stream B" in a Ghanaian basic school, "Form 2 ·
 * Class 2A" in an SHS, "Year 9 · Form 9R" in a British school, "Level 200 · Group B" at a
 * university. Chosen per school in Settings › Schools; every academic screen reads them here.
 * Pass a school where there is no current one, such as the family pages.
 */
export function useAcademicTerms(school?: () => Pick<Institution, "level_term" | "group_term" | "subject_term"> | null) {
  const { t } = useI18n();
  const current = school
    ? computed(school)
    : useCurrentInstitution().current;

  const groupTerm = computed<GroupTerm>(() => current.value?.group_term ?? "class");
  /** Many schools say "Class" for both; two fields with one name would be impossible to tell apart. */
  const levelTerm = computed<LevelTerm>(() => {
    const term = current.value?.level_term ?? "grade";
    return term === groupTerm.value
      ? "level"
      : term;
  });
  const subjectTerm = computed<SubjectTerm>(() => current.value?.subject_term ?? "subject");

  return computed(() => ({
    levels: t(`academics.vocab.level.${levelTerm.value}.many`),
    level: t(`academics.vocab.level.${levelTerm.value}.one`),
    courses: t(`academics.vocab.subject.${subjectTerm.value}.many`),
    course: t(`academics.vocab.subject.${subjectTerm.value}.one`),
    classes: t(`academics.vocab.group.${groupTerm.value}.many`),
    class: t(`academics.vocab.group.${groupTerm.value}.one`),
  }));
}
