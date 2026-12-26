import type { Ref } from "vue";

/**
 * Shows a change at once and saves it in the background. When saving fails the change is undone and
 * the server's error toast explains why. Only for changes that are easy to undo, such as removing an
 * entry from a list; never for money, marks, registers or enrolment.
 */
export function useOptimistic() {
  const { run } = useApiAction();

  return async <T extends object, R>(
    data: Ref<T | undefined>,
    change: (current: T) => T,
    action: () => Promise<R>,
    /** Loads the saved state again; used when the data changed in the meantime. */
    refresh: () => Promise<unknown>,
  ): Promise<R | null> => {
    const before = toRaw(data.value);
    if (!before) return run(action);

    const shown = change(before);
    data.value = shown;
    const result = await run(action);
    if (result === null) {
      if (toRaw(data.value) === shown) data.value = before;
      else await refresh();
    }
    return result;
  };
}
