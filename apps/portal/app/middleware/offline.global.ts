/** Without internet only some pages are on the device. The others say so instead of failing halfway. */
export default defineNuxtRouteMiddleware(async (to, from) => {
  if (import.meta.server || opensOffline(to.name)) return;

  const nuxtApp = useNuxtApp();
  const { online, checkConnection } = useOffline();
  // The app was started from the device (`public/sw.js`): the server may be gone.
  const startedHere = !nuxtApp.payload.serverRendered && from.matched.length === 0;
  if ((online.value && !startedHere) || await checkConnection()) return;

  if (from.matched.length === 0) {
    const { user } = useUserSession();
    return navigateTo(useLocalePath()(user.value
      ? offlineHome(user.value)
      : "/auth/offline"));
  }
  useToast().add({
    title: nuxtApp.$i18n.t("offline.pageNeedsInternet.title"),
    description: nuxtApp.$i18n.t("offline.pageNeedsInternet.description"),
    icon: "i-lucide-cloud-off",
    color: "warning",
  });
  return abortNavigation();
});
