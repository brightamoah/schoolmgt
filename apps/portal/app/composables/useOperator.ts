import type { Operator } from "@athena/contracts";

/** Who is signed in to the owner console. The session belongs to no school, so there is no `user`. */
export function useOperator() {
  const { session, fetch, clear } = useUserSession();
  const localePath = useLocalePath();

  const operator = computed<Operator | null>(() => session.value?.operator ?? null);
  const isOwner = computed<boolean>(() => operator.value?.role === "owner");
  const signingOut = ref<boolean>(false);

  async function signOut() {
    signingOut.value = true;
    try {
      await $fetch("/api/platform/auth/logout", { method: "POST" });
      await clear();
    }
    finally {
      // A full page load, so nothing this person saw stays in memory.
      await navigateTo(localePath("/console/login"), { external: true, replace: true });
    }
  }

  return {
    operator,
    isOwner,
    signingOut,
    refreshSession: fetch,
    signOut,
  };
}
