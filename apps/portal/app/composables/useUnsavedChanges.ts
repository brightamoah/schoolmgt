/** Forms on the current page with changes that are not saved yet. */
function useUnsavedForms() {
  return useState<Record<string, boolean>>("unsaved-forms", () => ({}));
}

/** Whether anything on the page would be lost by reloading its data. */
export function useHasUnsavedChanges() {
  const forms = useUnsavedForms();
  return computed<boolean>(() => Object.values(forms.value).some(Boolean));
}

/**
 * Registers a form whose fields are reset when its data reloads. The refresh button then asks
 * first, and the browser warns before the tab is reloaded or closed.
 */
export function useUnsavedChanges(changed: () => boolean) {
  const id = useId();
  const forms = useUnsavedForms();

  function warn(event: BeforeUnloadEvent) {
    if (changed()) event.preventDefault();
  }

  onMounted(() => {
    watch(changed, (value) => {
      forms.value = { ...forms.value, [id]: value };
    }, { immediate: true });
    window.addEventListener("beforeunload", warn);
  });

  onBeforeUnmount(() => {
    window.removeEventListener("beforeunload", warn);
    const { [id]: _, ...others } = forms.value;
    forms.value = others;
  });
}
