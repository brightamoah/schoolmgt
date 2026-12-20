<script lang="ts" setup>
definePageMeta({
  pageTitle: "admissions.title",
  pageDescription: "admissions.description",
  pageWidth: "lg",
});

const { t } = useI18n();
const localePath = useLocalePath();
const { selfSignupEnabled } = useTenant();

const steps = computed(() =>
  ([
    "enquire",
    "apply",
    "review",
    "offer",
    "enrol",
  ] as const).map((key, index) => ({
    key,
    number: String(index + 1).padStart(2, "0"),
    title: t(`admissions.steps.${key}.title`),
    description: t(`admissions.steps.${key}.description`),
  })),
);

const documents = computed<string[]>(() =>
  ([
    "identity",
    "reports",
    "photo",
    "guardian",
    "medical",
  ] as const).map(key =>
    t(`admissions.documents.${key}`),
  ),
);
</script>

<template>
  <div class="space-y-14">
    <section class="space-y-6">
      <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        {{ t("admissions.stepsTitle") }}
      </h2>

      <ol class="divide-y divide-default border-y border-default">
        <li
          v-for="step in steps"
          :key="step.key"
          class="grid grid-cols-[3rem_1fr] gap-4 py-6"
        >
          <span class="font-mono text-sm font-medium text-primary">
            {{ step.number }}
          </span>

          <div class="space-y-1">
            <h3 class="font-semibold text-highlighted">
              {{ step.title }}
            </h3>

            <p class="leading-relaxed text-muted">
              {{ step.description }}
            </p>
          </div>
        </li>
      </ol>
    </section>

    <section class="space-y-6">
      <div class="space-y-2">
        <h2 class="text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
          {{ t("admissions.documentsTitle") }}
        </h2>

        <p class="text-muted">
          {{ t("admissions.documentsDescription") }}
        </p>
      </div>

      <ul class="space-y-3">
        <li
          v-for="document in documents"
          :key="document"
          class="flex items-start gap-3"
        >
          <UIcon
            name="i-lucide-check"
            class="mt-1 size-4 shrink-0 text-primary"
          />

          <span class="text-default">
            {{ document }}
          </span>
        </li>
      </ul>
    </section>

    <UAlert
      icon="i-lucide-info"
      color="neutral"
      variant="subtle"
      :description="t('admissions.note')"
    />

    <div class="flex flex-wrap gap-3">
      <UButton
        v-if="selfSignupEnabled"
        :label="t('admissions.createAccount')"
        :to="localePath('/auth/signup')"
        trailing-icon="i-lucide-arrow-right"
        size="lg"
      />

      <UButton
        :label="t('admissions.questions')"
        :to="localePath('/help')"
        color="neutral"
        variant="outline"
        size="lg"
      />
    </div>
  </div>
</template>
