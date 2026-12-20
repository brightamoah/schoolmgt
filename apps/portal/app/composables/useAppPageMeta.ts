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

  const isFullWidth = computed<boolean>(() => route.meta.pageWidth === "full");

  const widthClass = computed<string>(() => {
    switch (route.meta.pageWidth) {
      case "sm":
        return "max-w-md";
      case "lg":
        return "max-w-3xl";
      default:
        return "max-w-xl";
    }
  });

  return {
    title,
    description,
    isFullWidth,
    widthClass,
  };
}
