/** Usual answers for a field that also accepts others, in the page's language. */
const options = {
  titles: [
    "mr",
    "mrs",
    "miss",
    "ms",
    "dr",
    "prof",
    "rev",
    "alhaji",
    "hajia",
    "nana",
  ],
  religions: [
    "christian",
    "muslim",
    "traditional",
    "hindu",
    "buddhist",
    "jewish",
    "none",
  ],
  departments: [
    "languages",
    "mathematics",
    "science",
    "humanities",
    "arts",
    "business",
    "technical",
    "computing",
    "sports",
    "administration",
  ],
} as const;

export function useOptionWords() {
  const { t } = useI18n();
  return (kind: keyof typeof options): string[] => options[kind].map(option => t(`options.${kind}.${option}`));
}
