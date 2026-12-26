/** People who manage the institution's settings only; everyone else lands on their own settings. */
export default defineNuxtRouteMiddleware(() => {
  const { can } = usePermissions();
  const localePath = useLocalePath();

  if (!can("settings.manage")) {
    return navigateTo(localePath("/settings"));
  }
});
