/** Where a signed-in person starts: families have their own page, everyone else the dashboard. */
export function useHomePath() {
  const { user } = useUserSession();
  const localePath = useLocalePath();

  return computed<string>(() =>
    localePath(user.value?.role === "guardian" || user.value?.role === "learner"
      ? "/family"
      : "/dashboard"));
}
