const ID = "saved-on-device";

/** Says that a change is kept on this device and not at the school yet. */
export function useSavedOnDevice() {
  const toast = useToast();
  const { t } = useI18n();

  function show() {
    toast.add({
      id: ID,
      title: t("offline.saved.title"),
      description: t("offline.saved.description"),
      icon: "i-lucide-hard-drive-download",
      color: "info",
    });
  }

  return {
    show,
    hide: () => toast.remove(ID),
  };
}
