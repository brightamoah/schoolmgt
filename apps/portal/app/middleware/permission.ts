import { hasPermission } from "@athena/contracts";

/**
 * Pages declare `permission` (or a list where any one is enough) in `definePageMeta`; people
 * without it go to the dashboard. The API routes enforce the same permissions, so this only keeps
 * the UI honest.
 */
export default defineNuxtRouteMiddleware((to) => {
  const permission = to.meta.permission;
  if (!permission) return;

  const { user } = useUserSession();
  const localePath = useLocalePath();

  const required = typeof permission === "string"
    ? [permission]
    : permission;
  const granted = user.value?.permissions ?? [];

  if (!required.some(item => hasPermission(granted, item))) {
    return navigateTo(localePath("/dashboard"));
  }
});
