<script lang="ts" setup>
definePageMeta({
  pageTitle: "programmes.title",
  pageDescription: "programmes.description",
  pageWidth: "lg",
});

const { t } = useI18n();
const localePath = useLocalePath();
const levels = useEducationLevels();
</script>

<template>
  <div class="space-y-12">
    <ul class="divide-y divide-default border-y border-default">
      <li
        v-for="level in levels"
        :key="level.key"
        class="grid gap-4 py-8 sm:grid-cols-[2.5rem_1fr]"
      >
        <UIcon
          :name="level.icon"
          class="mt-0.5 size-6 text-primary"
        />

        <div class="space-y-2">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 class="text-lg font-semibold text-highlighted">
              {{ level.title }}
            </h2>

            <span class="font-mono text-xs text-muted">
              {{ level.stage }}
            </span>
          </div>

          <p class="leading-relaxed text-muted">
            {{ level.description }}
          </p>
        </div>
      </li>
    </ul>

    <div class="space-y-5">
      <p class="text-muted">
        {{ t("programmes.note") }}
      </p>

      <UButton
        :label="t('programmes.cta')"
        :to="localePath('/admissions')"
        trailing-icon="i-lucide-arrow-right"
        size="lg"
      />
    </div>
  </div>
</template>
