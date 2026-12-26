/** What can be read without a school. Everything else first asks which school it is about. */
const openPages = new Set([
  "index",
  "about",
  "help",
  "programmes",
  "privacy",
  "terms",
  "find-school",
]);

export default defineNuxtRouteMiddleware((to) => {
  const systemAddress = useSystemAddress();
  const localePath = useLocalePath();
  const page = String(to.name ?? "").split("___")[0]!;

  if (systemAddress.value) {
    // Unknown pages keep their "not found" page.
    if (to.matched.length > 0 && !openPages.has(page)) return navigateTo(localePath("/find-school"));
  }
  else if (page === "find-school") {
    return navigateTo(localePath("/auth/login"));
  }
});
