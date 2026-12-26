import type { Ref } from "vue";

/**
 * Starts requests that had to wait for the school. With `immediate: Boolean(institutionId.value)`
 * Nuxt never starts them itself when the school list arrives after the page opened.
 */
export function useWhenSchoolKnown(institutionId: Ref<string | undefined>, start: (() => unknown)[]) {
  if (institutionId.value) return;
  const stop = watch(institutionId, (id) => {
    if (!id) return;
    stop();
    for (const run of start) void run();
  });
}
