<script lang="ts" setup>
import type { NavigationMenuItem } from "@nuxt/ui";
import { useEventListener } from "@vueuse/core";

/** The owner console: no school's name, menu or data. */
const { t } = useI18n();
const localePath = useLocalePath();
const { title } = useAppPageMeta();
const { operator, isOwner, signingOut, refreshSession, signOut } = useOperator();

// Back on a tab that was left open: the session may have ended meanwhile.
useEventListener(() => import.meta.client
  ? document
  : null, "visibilitychange", async () => {
  if (document.visibilityState !== "visible") return;
  await refreshSession();
  if (!operator.value) await navigateTo(localePath("/console/login"), { external: true, replace: true });
});

const links = computed<NavigationMenuItem[]>(() => [
  {
    label: t("console.nav.requests"),
    icon: "i-lucide-inbox",
    to: localePath("/console/requests"),
  },
  {
    label: t("console.nav.schools"),
    icon: "i-lucide-school",
    to: localePath("/console/schools"),
  },
  ...(isOwner.value
    ? [
        {
          label: t("console.nav.team"),
          icon: "i-lucide-users",
          to: localePath("/console/team"),
        },
        {
          label: t("console.nav.activity"),
          icon: "i-lucide-scroll-text",
          to: localePath("/console/activity"),
        },
      ]
    : []),
]);
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-default">
    <header class="border-b border-default">
      <UContainer class="flex h-16 items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-3">
          <AppLogo
            fallback-only
            variant="mark"
            class="h-8 w-auto shrink-0"
          />

          <h1 class="truncate text-lg font-semibold tracking-tight text-highlighted">
            {{ title }}
          </h1>
        </div>

        <div class="flex items-center gap-1">
          <span class="me-2 truncate text-sm text-muted max-md:hidden">{{ operator?.name }}</span>

          <AppRefreshButton />

          <AppLocaleSwitcher />

          <UColorModeButton
            color="neutral"
            variant="ghost"
            size="sm"
          />

          <UButton
            icon="i-lucide-log-out"
            :aria-label="t('common.signOut')"
            :title="t('common.signOut')"
            color="neutral"
            variant="ghost"
            size="sm"
            :loading="signingOut"
            class="max-md:min-h-9 max-md:min-w-9 justify-center"
            @click="signOut"
          />
        </div>
      </UContainer>
    </header>

    <UContainer class="flex-1 space-y-6 py-6">
      <AppPageTabs
        :items="links"
        :label="t('console.name')"
      />

      <main>
        <slot />
      </main>
    </UContainer>
  </div>
</template>
