import type { TenantContextResponse, ThemeNeutralColor, ThemePrimaryColor } from "@athena/contracts";

export function useTenant() {
  const { data, status } = useFetch<TenantContextResponse>("/api/tenant/context", {
    method: "GET",
    key: "tenant-context",
    lazy: true,
    getCachedData: getCachedFetchData,
  });

  const tenant = computed<TenantContextResponse["data"] | null>(() => data.value?.data ?? null);

  const name = computed<string>(() => tenant.value?.name ?? "");
  const host = computed<string>(() => tenant.value?.host ?? "");
  const slug = computed<string>(() => tenant.value?.slug ?? "");
  const primaryColor = computed<ThemePrimaryColor>(() => tenant.value?.primary_color ?? "brand");
  const neutralColor = computed<ThemeNeutralColor>(() => tenant.value?.neutral_color ?? "zinc");
  const logoUrl = computed<string | null>(() => tenant.value?.logo_url ?? null);

  const selfSignupEnabled = computed<boolean>(
    () => tenant.value?.self_signup_enabled ?? false,
  );

  /** True once the lookup has failed (unknown host, suspended institution, service down). */
  const failed = computed<boolean>(() => status.value === "error");

  return {
    tenant,
    failed,
    name,
    host,
    slug,
    primaryColor,
    neutralColor,
    logoUrl,
    selfSignupEnabled,
  };
}
