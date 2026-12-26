/** Follows `source` after a pause, so typing in a search box sends one request. */
export function useDebounced(source: Ref<string>, delay = 300): Readonly<Ref<string>> {
  const settled = ref<string>(source.value);
  let timer: ReturnType<typeof setTimeout> | undefined;

  watch(source, (value) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      settled.value = value;
    }, delay);
  });
  onScopeDispose(() => clearTimeout(timer));

  return readonly(settled);
}
