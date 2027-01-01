<script lang="ts" setup>
import type { Birthday } from "@athena/contracts";
import { localDate } from "@athena/contracts";

const SHOWN = 5;

const { t } = useI18n();
const { data, loading } = useDashboard();
const { current } = useCurrentInstitution();

const today = computed<string>(() => localDate(current.value?.timezone ?? "UTC"));
const birthdays = computed<Birthday[] | null>(() => data.value?.birthdays ?? null);
const open = ref<boolean>(false);
</script>

<template>
  <section
    v-if="loading || birthdays"
    class="overflow-hidden surface"
  >
    <header class="flex items-center justify-between gap-3 border-b border-default px-5 py-3.5">
      <h3 class="font-semibold text-highlighted">
        {{ t("birthdays.title") }}
      </h3>

      <UButton
        v-if="current"
        :label="t('birthdays.month')"
        color="neutral"
        variant="link"
        size="sm"
        class="p-0"
        @click="open = true"
      />
    </header>

    <div
      v-if="loading"
      class="space-y-4 px-5 py-4"
    >
      <USkeleton
        v-for="row in 3"
        :key="row"
        class="h-8 w-full"
      />
    </div>

    <p
      v-else-if="birthdays?.length === 0"
      class="px-5 py-6 text-sm text-muted"
    >
      {{ t("birthdays.noneSoon") }}
    </p>

    <template v-else-if="birthdays">
      <BirthdaysList
        :items="birthdays.slice(0, SHOWN)"
        :today="today"
      />

      <p
        v-if="birthdays.length > SHOWN"
        class="border-t border-default px-5 py-3 text-sm text-muted"
      >
        {{ t("birthdays.more", { count: birthdays.length - SHOWN }, birthdays.length - SHOWN) }}
      </p>
    </template>

    <BirthdaysMonthModal
      v-if="current && open"
      v-model:open="open"
      :institution="current"
      :today="today"
    />
  </section>
</template>
