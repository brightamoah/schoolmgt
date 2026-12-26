<script lang="ts" setup>
import type { Institution, LearnerAccount } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

definePageMeta({
  pageHeading: false,
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const learnerId = computed<string>(() => String(route.params.id));
/** Loaded by `FeesLearnerAccount` under the same key. */
const { data } = useNuxtData<{ data: LearnerAccount }>(`fees-account-${learnerId.value}`);
const learner = computed(() => data.value?.data.learner ?? null);
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-3">
      <UButton
        :label="t('fees.account.back')"
        :to="localePath('/fees/invoices')"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        class="-ms-2.5"
      />

      <div v-if="learner">
        <h1 class="type-app-title text-highlighted">
          <ULink :to="localePath(`/learners/${learner.id}`)">
            {{ learner.name }}
          </ULink>
        </h1>

        <p class="text-sm text-muted">
          {{ [learner.admission_number, learner.class_name].filter(Boolean).join(" · ") }}
        </p>
      </div>
    </div>

    <FeesLearnerAccount
      :key="learnerId"
      :institution="institution"
      :learner-id="learnerId"
    />
  </div>
</template>
