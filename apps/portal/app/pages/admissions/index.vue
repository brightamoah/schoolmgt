<script lang="ts" setup>
definePageMeta({
  pageTitle: "admissions.title",
  pageDescription: "admissions.description",
  pageWidth: "xl",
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
  <div class="grid items-start gap-8 lg:grid-cols-[1.5fr_0.85fr]">
    <section class="space-y-5">
      <h2 class="type-section text-highlighted">
        {{ t("admissions.stepsTitle") }}
      </h2>

      <ol
        v-reveal
        class="surface divide-y divide-default overflow-hidden"
      >
        <li
          v-for="step in steps"
          :key="step.key"
          class="grid grid-cols-[2.75rem_1fr] gap-4 p-6"
        >
          <span class="text-sm font-semibold tabular-nums text-primary">
            {{ step.number }}
          </span>

          <div class="space-y-1">
            <h3 class="font-semibold text-highlighted">
              {{ step.title }}
            </h3>

            <p class="text-sm leading-relaxed text-muted">
              {{ step.description }}
            </p>
          </div>
        </li>
      </ol>
    </section>

    <aside
      v-reveal="{ delay: 80 }"
      class="space-y-5 lg:sticky lg:top-24"
    >
      <div class="surface space-y-5 p-6">
        <DoodleCampusSketch
          variant="admissions"
          class="mx-auto w-64 text-muted"
        />

        <div class="space-y-1.5">
          <h2 class="type-card-title text-highlighted">
            {{ t("admissions.documentsTitle") }}
          </h2>

          <p class="text-sm text-muted">
            {{ t("admissions.documentsDescription") }}
          </p>
        </div>

        <ul class="space-y-3 border-t border-default pt-5">
          <li
            v-for="document in documents"
            :key="document"
            class="flex items-start gap-2.5 text-sm"
          >
            <UIcon
              name="i-lucide-check"
              class="mt-0.5 size-4 shrink-0 text-primary"
            />

            <span class="text-default">
              {{ document }}
            </span>
          </li>
        </ul>
      </div>

      <UAlert
        icon="i-lucide-info"
        color="neutral"
        variant="subtle"
        :description="t('admissions.note')"
      />

      <div class="flex flex-col gap-2.5">
        <UButton
          :label="t('applications.public.apply')"
          :to="localePath('/admissions/apply')"
          trailing-icon="i-lucide-arrow-right"
          size="lg"
          block
        />

        <UButton
          v-if="selfSignupEnabled"
          :label="t('admissions.createAccount')"
          :to="localePath('/auth/signup')"
          color="neutral"
          variant="outline"
          size="lg"
          block
        />

        <UButton
          :label="t('admissions.questions')"
          :to="localePath('/help')"
          color="neutral"
          variant="outline"
          size="lg"
          block
        />
      </div>
    </aside>
  </div>
</template>
