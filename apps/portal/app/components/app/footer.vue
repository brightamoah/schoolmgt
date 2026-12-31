<script lang="ts" setup>
const { t } = useI18n();
const localePath = useLocalePath();
const { name: tenantName, host: tenantHost } = useTenant();
const { footerColumns, policyLinks } = usePortalNavigation();

const year = new Date(useRenderTime()).getUTCFullYear();

const siteName = computed<string>(() => tenantName.value || t("app.name"));
</script>

<template>
  <UFooter
    :ui="{
      root: 'panel-ink border-0 border-t border-ink-default text-ink-default',
      top: 'border-b border-ink-default py-12 lg:py-16',
      container: 'gap-y-4 py-6 lg:py-6',
      left: 'mt-0 text-xs text-ink-muted',
      right: 'flex-wrap gap-x-1',
    }"
  >
    <template #top>
      <UContainer>
        <UFooterColumns
          :columns="footerColumns"
          :ui="{
            root: 'xl:gap-16',
            left: 'mb-12',
            center: 'grid grid-flow-row grid-cols-2 gap-8 sm:grid-cols-3 xl:col-span-2',
            label: 'text-sm font-semibold text-ink-highlighted',
            list: 'mt-4 space-y-3',
            link: 'text-ink-muted transition-colors hover:text-ink-highlighted',
          }"
        >
          <template #left>
            <div class="max-w-xs space-y-4">
              <ULink
                :to="localePath('/')"
                :aria-label="siteName"
                class="inline-block max-w-full overflow-hidden rounded-lg"
              >
                <AppLogo
                  tone="ink"
                  class="block h-10 sm:h-12 w-auto max-w-full rounded-lg"
                />
              </ULink>

              <p class="text-sm leading-relaxed text-ink-muted">
                {{ t("app.tagline") }}
              </p>

              <p
                v-if="tenantHost"
                class="text-xs text-ink-dimmed"
              >
                {{ tenantHost }}
              </p>
            </div>
          </template>
        </UFooterColumns>
      </UContainer>
    </template>

    <template #left>
      <p>
        © {{ year }} {{ siteName }}
        <span v-if="tenantName">
          · {{ t("footer.poweredBy") }}
        </span>
      </p>
    </template>

    <template #right>
      <ULink
        v-for="link in policyLinks"
        :key="String(link.to)"
        :to="link.to"
        class="px-2 text-xs text-ink-muted transition-colors hover:text-ink-highlighted"
      >
        {{ link.label }}
      </ULink>

      <USeparator
        orientation="vertical"
        :ui="{ border: 'border-ink-default' }"
        class="mx-1.5 hidden h-4 sm:block"
      />

      <AppLocaleSwitcher tone="ink" />

      <UColorModeButton
        color="neutral"
        variant="ghost"
        size="sm"
        class="text-ink-muted hover:text-ink-highlighted hover:bg-ink-elevated"
      />
    </template>
  </UFooter>
</template>
