<script lang="ts" setup>
definePageMeta({
  middleware: "auth",
  pageTitle: "admin.dashboard.title",
  pageWidth: "lg",
});

const { t } = useI18n();
const { user } = useUserSession();
const { name: tenantName, host: tenantHost } = useTenant();

const isAdmin = computed<boolean>(
  () => user.value?.role === "tenant_admin" || user.value?.role === "institution_admin",
);

const actionCards = computed(() => [
  ...(isAdmin.value
    ? [
        {
          label: t("nav.mailSettings"),
          description: t("admin.dashboard.mailDesc"),
          to: "/admin/settings/mail",
          icon: "i-lucide-mail",
          badge: t("admin.dashboard.mailLabel"),
        },
      ]
    : []),
  {
    label: t("nav.changePassword"),
    description: t("admin.dashboard.passwordDesc"),
    to: "/account/password",
    icon: "i-lucide-key-round",
    badge: t("admin.dashboard.sessionLabel"),
  },
]);
</script>

<template>
  <div class="space-y-8">
    <div class="rounded-xl border border-default p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div class="space-y-1">
          <p class="text-xs font-semibold uppercase tracking-wider text-primary">
            {{ t("admin.dashboard.profileTitle") }}
          </p>

          <h2
            v-if="user"
            class="text-xl font-bold text-highlighted"
          >
            {{ user.name }}
          </h2>

          <p
            v-if="user"
            class="text-sm text-muted"
          >
            {{ user.email }}
          </p>

          <p
            v-else
            class="text-sm text-muted"
          >
            {{ t("admin.dashboard.loading") }}
          </p>
        </div>

        <div
          v-if="user"
          class="flex flex-wrap items-center gap-2"
        >
          <UBadge
            :label="user.role"
            color="primary"
            variant="subtle"
            size="md"
          />

          <UBadge
            v-if="tenantName"
            :label="tenantName"
            color="neutral"
            variant="outline"
            size="md"
          />
        </div>
      </div>

      <div class="grid gap-4 border-t border-default pt-4 sm:grid-cols-3">
        <div class="space-y-1">
          <span class="text-xs text-muted">{{ t("admin.dashboard.institutionLabel") }}</span>

          <p class="text-sm font-medium text-highlighted">
            {{ tenantName || user?.tenantSlug || "—" }}
          </p>
        </div>

        <div class="space-y-1">
          <span class="text-xs text-muted">{{ t("admin.dashboard.domainLabel") }}</span>

          <p class="text-sm font-medium text-highlighted truncate">
            {{ tenantHost || "localhost" }}
          </p>
        </div>

        <div class="space-y-1">
          <span class="text-xs text-muted">{{ t("admin.dashboard.sessionLabel") }}</span>

          <p class="text-sm font-medium text-success flex items-center gap-1.5">
            <UIcon
              name="i-lucide-shield-check"
              class="size-4 text-success"
            />

            {{ t("admin.dashboard.sessionActive") }}
          </p>
        </div>
      </div>
    </div>

    <section class="space-y-4">
      <h3 class="text-base font-semibold text-highlighted">
        {{ t("admin.dashboard.quickActions") }}
      </h3>

      <div class="grid gap-4 sm:grid-cols-2">
        <NuxtLink
          v-for="action in actionCards"
          :key="action.to"
          :to="action.to"
          class="group rounded-xl border border-default p-5 space-y-3 transition-colors hover:border-primary/50"
        >
          <div class="flex items-center justify-between">
            <UIcon
              :name="action.icon"
              class="size-5 text-primary"
            />

            <UBadge
              :label="action.badge"
              color="neutral"
              variant="subtle"
              size="xs"
            />
          </div>

          <div class="space-y-1">
            <div class="flex items-center gap-1.5 font-semibold text-highlighted group-hover:text-primary transition-colors text-sm sm:text-base">
              <span>{{ action.label }}</span>

              <UIcon
                name="i-lucide-arrow-right"
                class="size-4 opacity-0 transition-opacity group-hover:opacity-100"
              />
            </div>

            <p class="text-xs text-muted leading-relaxed">
              {{ action.description }}
            </p>
          </div>
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
