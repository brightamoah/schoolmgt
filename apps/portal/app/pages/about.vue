<script lang="ts" setup>
definePageMeta({
  pageTitle: "about.title",
  pageDescription: "about.description",
  pageWidth: "lg",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { name: tenantName } = useTenant();

const principles = computed(() =>
  ([
    "ownership",
    "everyLevel",
    "accessible",
    "reliable",
  ] as const).map(key => ({
    key,
    icon: {
      ownership: "i-lucide-shield-check",
      everyLevel: "i-lucide-graduation-cap",
      accessible: "i-lucide-languages",
      reliable: "i-lucide-activity",
    }[key],
    title: t(`about.principles.${key}.title`),
    description: t(`about.principles.${key}.description`),
  })),
);
</script>

<template>
  <div class="space-y-14">
    <section class="space-y-4">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("about.missionTitle") }}
      </h2>

      <p class="text-lg leading-relaxed text-muted">
        {{ t("about.missionBody") }}
      </p>
    </section>

    <section class="space-y-6">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("about.principlesTitle") }}
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <div
          v-for="principle in principles"
          :key="principle.key"
          class="space-y-2.5 rounded-xl border border-default bg-elevated/30 p-6 transition-colors hover:border-primary/40"
        >
          <div class="flex items-center gap-3">
            <UIcon
              :name="principle.icon"
              class="size-5 text-primary"
            />

            <h3 class="font-semibold text-highlighted">
              {{ principle.title }}
            </h3>
          </div>

          <p class="text-sm leading-relaxed text-muted">
            {{ principle.description }}
          </p>
        </div>
      </div>
    </section>

    <section class="space-y-4 border-t border-default pt-10">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("about.operatorTitle") }}
      </h2>

      <p class="leading-relaxed text-muted">
        {{ tenantName ? t("about.operatorTenant", { tenant: tenantName }) : t("about.operatorDefault") }}
      </p>

      <div class="flex flex-wrap gap-3 pt-2">
        <UButton
          :label="t('nav.programmes')"
          :to="localePath('/programmes')"
          trailing-icon="i-lucide-arrow-right"
        />

        <UButton
          :label="t('nav.help')"
          :to="localePath('/help')"
          color="neutral"
          variant="outline"
        />
      </div>
    </section>
  </div>
</template>
