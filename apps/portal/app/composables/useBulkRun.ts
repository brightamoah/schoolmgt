export type BulkFailure<T> = { item: T; name: string; reason: string };

/** How long to wait when the server says there were too many requests. */
const WAIT_MS = 15_000;
const MAX_WAITS = 5;

/**
 * Does the same thing for many people or classes, one request each, so every one is checked and
 * recorded on its own. One that is refused does not stop the others: it is listed with the reason.
 */
export function useBulkRun<T>(name: (item: T) => string) {
  const { describeError } = useServerToast();
  const running = ref<boolean>(false);
  const total = ref<number>(0);
  const done = ref<number>(0);
  const failures = shallowRef<BulkFailure<T>[]>([]);
  let stopped = false;

  useUnsavedChanges(() => running.value);

  async function attempt(item: T, send: (item: T) => Promise<unknown>) {
    for (let waits = 0; ; waits++) {
      try {
        await send(item);
        return;
      }
      catch (error) {
        const status = (error as { status?: number } | null)?.status;
        if (status !== 429 || waits === MAX_WAITS || stopped) {
          const { title, description } = describeError(error);
          failures.value = [
            ...failures.value,
            {
              item,
              name: name(item),
              reason: description ?? title,
            },
          ];
          return;
        }
        await new Promise(resolve => setTimeout(resolve, WAIT_MS));
      }
    }
  }

  /** Resolves when all are done or `stop()` was called. */
  async function start(items: readonly T[], send: (item: T) => Promise<unknown>) {
    stopped = false;
    running.value = true;
    total.value = items.length;
    done.value = 0;
    failures.value = [];
    for (const item of items) {
      if (stopped) break;
      await attempt(item, send);
      done.value += 1;
    }
    running.value = false;
  }

  function stop() {
    stopped = true;
  }
  onBeforeUnmount(stop);

  function reset() {
    total.value = 0;
    done.value = 0;
    failures.value = [];
  }

  return {
    running: readonly(running),
    total: readonly(total),
    done: readonly(done),
    failures: computed<BulkFailure<T>[]>(() => failures.value),
    /** Something ran, whether or not it is finished. */
    started: computed<boolean>(() => total.value > 0),
    succeeded: computed<number>(() => done.value - failures.value.length),
    start,
    stop,
    reset,
  };
}
