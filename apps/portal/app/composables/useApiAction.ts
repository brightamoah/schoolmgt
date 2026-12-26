/**
 * Runs a mutation with consistent feedback: the toast the server sent with its answer, or with its
 * error. Returns the result, or `null` when it failed.
 */
export function useApiAction() {
  const { showResult, showError } = useServerToast();
  const pending = ref<boolean>(false);

  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    pending.value = true;
    try {
      const result = await action();
      showResult(result);
      return result;
    }
    catch (error) {
      showError(error);
      return null;
    }
    finally {
      pending.value = false;
    }
  }

  return { run, pending };
}
