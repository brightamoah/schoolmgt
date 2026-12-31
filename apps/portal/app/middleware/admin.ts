/** People who manage the institution's settings only; everyone else lands on their own settings. */
export default defineNuxtRouteMiddleware((to) => {
  const { can, canEverywhere } = usePermissions();
  const localePath = useLocalePath();

  // Some settings belong to one school; the others are shared by all of them.
  const allowed = to.meta.everySchool === false
    ? can("settings.manage")
    : canEverywhere("settings.manage");
  if (!allowed) {
    return navigateTo(localePath("/settings"));
  }
});
