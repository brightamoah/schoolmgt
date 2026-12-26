/** Pages for people who are not signed in, such as sign-in. Everyone else goes to their home page. */
export default defineNuxtRouteMiddleware(async () => {
  const { loggedIn, fetch } = useUserSession();
  const home = useHomePath();

  // They may have signed in from another tab.
  if (!loggedIn.value && import.meta.client && !useNuxtApp().isHydrating) {
    await fetch();
  }

  if (loggedIn.value) {
    return navigateTo(home.value, { replace: true });
  }
});
