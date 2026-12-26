<script lang="ts" setup>
definePageMeta({
  pageTitle: "programmes.title",
  pageDescription: "programmes.description",
  pageWidth: "xl",
});

const { t } = useI18n();
const localePath = useLocalePath();
const levels = useEducationLevels();
</script>

<template>
  <div class="space-y-10">
    <div class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="(level, index) in levels"
        :key="level.key"
        v-reveal="{ delay: index * 55 }"
        class="surface hover-lift flex flex-col gap-5 p-6 sm:p-7"
      >
        <div class="flex items-center justify-between gap-3">
          <UIcon
            :name="level.icon"
            class="size-5 text-primary"
          />

          <span class="text-xs tabular-nums text-dimmed">
            {{ String(index + 1).padStart(2, "0") }}
          </span>
        </div>

        <div class="flex-1 space-y-2">
          <h2 class="type-card-title text-highlighted">
            {{ level.title }}
          </h2>

          <p class="text-sm leading-relaxed text-muted">
            {{ level.description }}
          </p>
        </div>

        <div class="border-t border-default pt-4">
          <UBadge
            :label="level.stage"
            color="neutral"
            variant="subtle"
          />
        </div>
      </article>
    </div>

    <div
      v-reveal
      class="surface flex flex-wrap items-center justify-between gap-6 p-6 sm:px-8"
    >
      <div class="flex items-center gap-6">
        <DoodleCampusSketch
          variant="classroom"
          class="hidden h-28 w-auto shrink-0 text-muted sm:h-32 md:block"
        />

        <div class="space-y-2">
          <DoodleSpark
            variant="squiggle"
            class="w-24 text-primary/60"
          />

          <p class="max-w-xl text-sm leading-relaxed text-muted">
            {{ t("programmes.note") }}
          </p>
        </div>
      </div>

      <UButton
        :label="t('programmes.cta')"
        :to="localePath('/admissions')"
        trailing-icon="i-lucide-arrow-right"
        size="lg"
      />
    </div>
  </div>
</template>
