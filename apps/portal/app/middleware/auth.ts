export default defineNuxtRouteMiddleware(async (to) => {
  const { loggedIn, fetch } = useUserSession();
  const localePath = useLocalePath();

  if (!loggedIn.value) {
    await fetch();
  }

  if (!loggedIn.value) {
    // Nobody can sign in without the server, but this device may open with a PIN.
    if (import.meta.client && !await useOffline().checkConnection()) {
      return navigateTo({
        path: localePath("/auth/offline"),
        query: { to: to.fullPath },
      });
    }
    return navigateTo(localePath("/auth/login"));
  }
});
