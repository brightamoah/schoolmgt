/** Pages of the owner console. `consoleOwner` pages are for owners; the API routes check both again. */
export default defineNuxtRouteMiddleware(async (to) => {
  const { operator, isOwner, refreshSession } = useOperator();
  const localePath = useLocalePath();

  // Sessions end after 30 minutes without use, so the browser asks on every page.
  if (!operator.value || (import.meta.client && !useNuxtApp().isHydrating)) await refreshSession();
  if (!operator.value) return navigateTo(localePath("/console/login"));
  if (to.meta.consoleOwner && !isOwner.value) return navigateTo(localePath("/console/requests"));
});
