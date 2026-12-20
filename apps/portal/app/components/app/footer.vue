<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const { name: tenantName } = useTenant();
const { footerColumns } = usePortalNavigation();

const year = new Date().getFullYear();
</script>

<template>
  <footer class="border-t border-default bg-default">
    <UContainer class="py-12 sm:py-16">
      <div class="grid grid-cols-2 gap-8 lg:grid-cols-5">
        <div class="col-span-2 space-y-4">
          <ULink
            :to="localePath('/')"
            class="inline-flex items-center gap-2.5 font-semibold text-highlighted"
          >
            <AppLogo class="h-5 w-auto shrink-0" />

            <span class="text-base tracking-tight">
              {{ t("app.name") }}
            </span>
          </ULink>

          <p class="max-w-xs text-sm leading-relaxed text-muted">
            {{ t("app.tagline") }}
          </p>

          <p
            v-if="tenantName"
            class="text-xs font-mono text-dimmed"
          >
            {{ tenantName }}
          </p>
        </div>

        <div
          v-for="column in footerColumns"
          :key="column.key"
          class="space-y-3"
        >
          <h3 class="text-xs font-mono uppercase tracking-wider text-highlighted">
            {{ column.title }}
          </h3>

          <ul class="space-y-2.5">
            <li
              v-for="link in column.links"
              :key="link.to"
            >
              <ULink
                :to="link.to"
                class="text-sm text-muted transition-colors hover:text-highlighted"
              >
                {{ link.label }}
              </ULink>
            </li>
          </ul>
        </div>
      </div>

      <div class="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-default pt-6">
        <p class="text-xs text-muted">
          © {{ year }} {{ tenantName || t("app.name") }}
          <span
            v-if="tenantName"
            class="text-dimmed"
          >
            · {{ t("footer.poweredBy") }}
          </span>
        </p>

        <div class="flex items-center gap-2">
          <AppLocaleSwitcher />

          <UColorModeButton
            color="neutral"
            variant="ghost"
            size="sm"
          />
        </div>
      </div>
    </UContainer>
  </footer>
</template>
