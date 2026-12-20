export default defineNuxtRouteMiddleware(async () => {
  const { loggedIn, fetch } = useUserSession();
  const localePath = useLocalePath();

  if (!loggedIn.value) {
    await fetch();
  }

  if (!loggedIn.value) {
    return navigateTo(localePath("/auth/login"));
  }
});
