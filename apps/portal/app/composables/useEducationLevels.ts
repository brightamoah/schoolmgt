export interface EducationLevel {
  key: string;
  icon: string;
  title: string;
  stage: string;
  description: string;
}

const LEVELS = [
  { key: "earlyYears", icon: "i-lucide-baby" },
  { key: "primary", icon: "i-lucide-pencil" },
  { key: "secondary", icon: "i-lucide-book-open" },
  { key: "tvet", icon: "heroicons:wrench-screwdriver" },
  { key: "college", icon: "i-lucide-library" },
  { key: "university", icon: "i-lucide-graduation-cap" },
] as const;

export function useEducationLevels() {
  const { t } = useI18n();

  return computed<EducationLevel[]>(() =>
    LEVELS.map(level => ({
      key: level.key,
      icon: level.icon,
      title: t(`levels.${level.key}.title`),
      stage: t(`levels.${level.key}.stage`),
      description: t(`levels.${level.key}.description`),
    })),
  );
}
