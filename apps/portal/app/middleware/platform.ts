/** Pages for the people who run the whole system. The API routes check it again. */
export default defineNuxtRouteMiddleware(() => {
  const { user } = useUserSession();
  const localePath = useLocalePath();

  if (!user.value?.platformAdmin) {
    return navigateTo(localePath("/dashboard"));
  }
});
