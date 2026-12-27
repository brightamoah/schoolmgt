<script lang="ts" setup>
definePageMeta({
  pageTitle: "about.title",
  pageDescription: "about.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { name: tenantName } = useTenant();

const stats = computed(() => [
  {
    key: "stages",
    value: "6",
    label: t("about.stats.stages"),
  },
  {
    key: "languages",
    value: "3",
    label: t("about.stats.languages"),
  },
  {
    key: "selfHosted",
    value: "100%",
    label: t("about.stats.selfHosted"),
  },
  {
    key: "isolation",
    value: "1:1",
    label: t("about.stats.isolation"),
  },
]);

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
  <div class="space-y-16">
    <section class="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
      <div class="space-y-4">
        <div>
          <h2 class="type-section text-highlighted">
            {{ t("about.missionTitle") }}
          </h2>

          <DoodleUnderline class="mt-1 h-2.5 w-36 text-primary/70" />
        </div>

        <p class="type-lead text-muted sm:text-lg">
          {{ t("about.missionBody") }}
        </p>

        <DoodleEditorialScene
          variant="community"
          class="mt-4 w-72 max-w-full text-muted sm:w-80"
        />
      </div>

      <dl
        v-reveal="{ delay: 80 }"
        class="surface grid grid-cols-2 overflow-hidden"
      >
        <div
          v-for="(stat, index) in stats"
          :key="stat.key"
          class="space-y-1 p-6"
          :class="[
            index % 2 === 1 ? 'border-l border-default' : '',
            index >= 2 ? 'border-t border-default' : '',
          ]"
        >
          <dd class="text-2xl font-semibold tabular-nums tracking-tight text-highlighted sm:text-3xl">
            {{ stat.value }}
          </dd>

          <dt class="text-xs text-muted">
            {{ stat.label }}
          </dt>
        </div>
      </dl>
    </section>

    <section class="space-y-6">
      <h2 class="type-section text-highlighted">
        {{ t("about.principlesTitle") }}
      </h2>

      <div class="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="(principle, index) in principles"
          :key="principle.key"
          v-reveal="{ delay: index * 55 }"
          class="surface hover-lift space-y-3 p-6 sm:p-7"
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

    <section
      v-reveal="{ direction: 'scale' }"
      class="panel-ink flex flex-col gap-6 rounded-2xl p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10"
    >
      <div class="max-w-xl space-y-2.5">
        <h2 class="inline-flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink-highlighted">
          <span>{{ t("about.operatorTitle") }}</span>

          <DoodleSpark
            variant="burst"
            class="size-6 shrink-0 text-ink-accent opacity-80"
          />
        </h2>

        <p class="text-sm leading-relaxed text-ink-muted">
          {{ tenantName ? t("about.operatorTenant", { tenant: tenantName }) : t("about.operatorDefault") }}
        </p>
      </div>

      <div class="flex shrink-0 flex-wrap gap-3">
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
          class="bg-ink-elevated text-ink-highlighted ring-ink-accented shadow-none hover:bg-ink-accented"
        />
      </div>
    </section>
  </div>
</template>
