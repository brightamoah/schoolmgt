import type { TenantContextResponse, TenantSummary } from "@athena/contracts";

export function useTenant() {
  const { data, status } = useFetch<TenantContextResponse>("/api/tenant/context", {
    key: "tenant-context",
    lazy: true,
  });

  const tenant = computed<TenantSummary | null>(() => data.value?.data ?? null);

  const name = computed<string>(() => tenant.value?.name ?? "");
  const host = computed<string>(() => tenant.value?.host ?? "");
  const slug = computed<string>(() => tenant.value?.slug ?? "");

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
    selfSignupEnabled,
  };
}
