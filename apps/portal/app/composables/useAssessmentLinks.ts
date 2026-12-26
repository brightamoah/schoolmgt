import type { NavigationMenuItem } from "@nuxt/ui";

/**
 * Assessment tabs: the assessments of a term (and the mark sheet), then class results (and the
 * report cards opened from them).
 */
export function useAssessmentLinks() {
  const { t } = useI18n();
  const localePath = useLocalePath();
  const route = useRoute();

  function isUnder(path: string): boolean {
    const target = localePath(path);
    return route.path === target || route.path.startsWith(`${target}/`);
  }

  return computed<NavigationMenuItem[]>(() => [
    {
      label: t("assessment.tabs.assessments"),
      icon: "i-lucide-notebook-pen",
      to: localePath("/assessment"),
      active: !isUnder("/assessment/results") && !isUnder("/assessment/report") && isUnder("/assessment"),
    },
    {
      label: t("assessment.tabs.results"),
      icon: "i-lucide-chart-no-axes-column",
      to: localePath("/assessment/results"),
      active: isUnder("/assessment/results") || isUnder("/assessment/report"),
    },
  ]);
}
