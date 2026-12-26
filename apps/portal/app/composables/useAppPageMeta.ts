export function useAppPageMeta() {
  const route = useRoute();
  const { t } = useI18n();

  const title = computed<string | undefined>(() => {
    const key = route.meta.pageTitle;
    if (!key) {
      return undefined;
    }

    return t(key);
  });

  const description = computed<string | undefined>(() => {
    const key = route.meta.pageDescription;
    if (!key) {
      return undefined;
    }

    return t(key);
  });

  /** Whether the bar holds the page's `h1`; a page such as a learner's has its own. */
  const showHeading = computed<boolean>(() => Boolean(title.value) && route.meta.pageHeading !== false);

  const isFullWidth = computed<boolean>(() => route.meta.pageWidth === "full");

  const widthClass = computed<string>(() => {
    switch (route.meta.pageWidth) {
      case "sm":
        return "max-w-md";
      case "md":
        return "max-w-3xl";
      case "lg":
        return "max-w-5xl";
      case "xl":
        return "w-full";
      default:
        return "max-w-2xl";
    }
  });

  return {
    title,
    description,
    showHeading,
    isFullWidth,
    widthClass,
  };
}
