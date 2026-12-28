/** What can be read without a school. Everything else first asks which school it is about. */
const openPages = new Set([
  "index",
  "about",
  "help",
  "programmes",
  "privacy",
  "terms",
  "find-school",
  "request-school",
  "request-school-confirm",
]);
const systemOnly = new Set(["find-school", "request-school", "request-school-confirm"]);

export default defineNuxtRouteMiddleware((to) => {
  const systemAddress = useSystemAddress();
  const localePath = useLocalePath();
  const page = String(to.name ?? "").split("___")[0]!;

  const consolePage = page === "console" || page.startsWith("console-");
  if (useConsoleAddress().value) {
    if (to.matched.length > 0 && (!consolePage || page === "console")) return navigateTo(localePath("/console/requests"));
    return;
  }
  // Everywhere else the console does not exist.
  if (consolePage) return abortNavigation(createError({ status: 404, statusText: "Page not found" }));

  if (systemAddress.value) {
    // Unknown pages keep their "not found" page.
    if (to.matched.length > 0 && !openPages.has(page)) return navigateTo(localePath("/find-school"));
  }
  else if (systemOnly.has(page)) {
    return navigateTo(localePath("/auth/login"));
  }
});
