/** Guardians and learners have no staff dashboard: their home is the family page. */
export default defineNuxtRouteMiddleware(() => {
  const { user } = useUserSession();
  const localePath = useLocalePath();

  if (user.value?.role === "guardian" || user.value?.role === "learner") {
    return navigateTo(localePath("/family"));
  }
});
