import { breakpointsTailwind, useBreakpoints, useMounted } from "@vueuse/core";

/**
 * SSR-safe Tailwind viewport helpers powered by VueUse.
 *
 * `isMobile` / `isCompact` stay `false` during SSR and the initial hydration pass so server and
 * client markup always match, then reflect the live viewport immediately on mount.
 */
export function useScreen() {
  const mounted = useMounted();
  const breakpoints = useBreakpoints(breakpointsTailwind);

  const smallerSm = breakpoints.smaller("sm");
  const smallerMd = breakpoints.smaller("md");
  const betweenMdLg = breakpoints.between("md", "lg");
  const greaterOrEqualMd = breakpoints.greaterOrEqual("md");
  const greaterOrEqualLg = breakpoints.greaterOrEqual("lg");
  const greaterOrEqualXl = breakpoints.greaterOrEqual("xl");

  const isCompact = computed<boolean>(() => mounted.value && smallerSm.value);
  const isMobile = computed<boolean>(() => mounted.value && smallerMd.value);
  const isTablet = computed<boolean>(() => mounted.value && betweenMdLg.value);
  const isMdUp = computed<boolean>(() => !mounted.value || greaterOrEqualMd.value);
  const isDesktop = computed<boolean>(() => !mounted.value || greaterOrEqualLg.value);
  const isWide = computed<boolean>(() => !mounted.value || greaterOrEqualXl.value);

  return {
    mounted,
    breakpoints,
    isCompact,
    isMobile,
    isTablet,
    isMdUp,
    isDesktop,
    isWide,
  };
}
