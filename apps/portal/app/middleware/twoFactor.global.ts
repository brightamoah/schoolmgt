/** While the school waits for someone to set up two-step sign-in, only the security page opens. */
export default defineNuxtRouteMiddleware((to) => {
  const { user } = useUserSession();
  const localePath = useLocalePath();
  if (!user.value?.twoFactorSetup || to.meta.layout !== "dashboard") return;

  const page = String(to.name ?? "").split("___")[0]!;
  if (page !== "settings-security") return navigateTo(localePath("/settings/security"));
});
