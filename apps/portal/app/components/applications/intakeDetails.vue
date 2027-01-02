<script lang="ts" setup>
import type { Intake } from "@athena/contracts";
import { acceptsApplications } from "@athena/contracts";

const {
  intake,
  today,
  canManage = false,
} = defineProps<{
  intake: Intake | null;
  today: string;
  canManage?: boolean;
}>();

const emit = defineEmits<{
  edit: [intake: Intake];
  delete: [intake: Intake];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const terms = useAcademicTerms();

const statusBadge = computed<{ label: string; color: "success" | "neutral" }>(() => {
  if (!intake) return { label: "", color: "neutral" };
  if (acceptsApplications(intake, today)) {
    return {
      label: t("applications.intakes.accepting"),
      color: "success",
    };
  }
  return {
    label: intake.status === "open"
      ? t("applications.intakes.outsideDates")
      : t(`applications.intakes.statuses.${intake.status}`),
    color: "neutral",
  };
});

const summary = computed(() => {
  if (!intake) return { taken: 0, seats: 0, hasLimits: false };
  const taken = intake.levels.reduce((sum, item) => sum + item.taken, 0);
  const limited = intake.levels.filter(item => item.seats !== null);
  const seats = limited.reduce((sum, item) => sum + (item.seats ?? 0), 0);
  return {
    taken,
    seats,
    hasLimits: limited.length > 0,
  };
});
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="intake?.name ?? ''"
    :description="intake ? `${intake.year_name} · ${formatDay(intake.opens_on, locale)} – ${formatDay(intake.closes_on, locale)}` : undefined"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template
      v-if="intake"
      #body
    >
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <UBadge
            :label="statusBadge.label"
            :color="statusBadge.color"
            variant="subtle"
            size="lg"
          />

          <span class="text-xs text-muted tabular-nums">
            {{ formatDay(intake.opens_on, locale) }} – {{ formatDay(intake.closes_on, locale) }}
          </span>
        </div>

        <dl class="grid grid-cols-3 gap-3">
          <div class="rounded-lg border border-default bg-muted/30 p-3.5">
            <dt class="text-xs text-muted">
              {{ t("applications.tabs.applications") }}
            </dt>

            <dd class="mt-1 text-xl font-semibold tabular-nums text-highlighted">
              {{ intake.application_count }}
            </dd>
          </div>

          <div class="rounded-lg border border-default bg-muted/30 p-3.5">
            <dt class="text-xs text-muted">
              {{ t("applications.statuses.offered") }}
            </dt>

            <dd class="mt-1 text-xl font-semibold tabular-nums text-highlighted">
              {{ summary.hasLimits ? `${summary.taken}/${summary.seats}` : summary.taken }}
            </dd>
          </div>

          <div class="rounded-lg border border-default bg-muted/30 p-3.5">
            <dt class="text-xs text-muted">
              {{ terms.levels }}
            </dt>

            <dd class="mt-1 text-xl font-semibold tabular-nums text-highlighted">
              {{ intake.levels.length }}
            </dd>
          </div>
        </dl>

        <section
          v-if="intake.instructions"
          class="space-y-1.5 rounded-lg border border-default bg-muted/25 p-4 text-sm"
        >
          <h3 class="font-medium text-highlighted">
            {{ t("applications.intakes.instructions") }}
          </h3>

          <p class="whitespace-pre-line text-muted">
            {{ intake.instructions }}
          </p>
        </section>

        <section class="space-y-3">
          <h3 class="text-sm font-semibold text-highlighted">
            {{ t("applications.intakes.placesByLevel") }}
          </h3>

          <ul class="divide-y divide-default rounded-lg border border-default">
            <li
              v-for="level in intake.levels"
              :key="level.level_id"
              class="space-y-1.5 px-4 py-3 text-sm"
            >
              <div class="flex items-center justify-between gap-4">
                <span class="font-medium text-highlighted">{{ level.level_name }}</span>

                <span class="tabular-nums text-muted">
                  {{ level.seats === null
                    ? t("applications.intakes.taken", { taken: level.taken })
                    : t("applications.intakes.takenOf", { taken: level.taken, seats: level.seats }) }}
                </span>
              </div>

              <UProgress
                v-if="level.seats !== null"
                :model-value="Math.min(level.taken, level.seats)"
                :max="level.seats"
                size="xs"
                :color="level.taken >= level.seats ? 'warning' : 'primary'"
              />
            </li>
          </ul>
        </section>
      </div>
    </template>

    <template
      v-if="intake && canManage"
      #footer
    >
      <div class="flex w-full items-center justify-between gap-2">
        <UButton
          :label="t('common.delete')"
          icon="i-lucide-trash-2"
          color="error"
          variant="ghost"
          :disabled="intake.application_count > 0"
          @click="emit('delete', intake)"
        />

        <UButton
          :label="t('common.edit')"
          icon="i-lucide-pencil"
          @click="emit('edit', intake)"
        />
      </div>
    </template>
  </USlideover>
</template>
