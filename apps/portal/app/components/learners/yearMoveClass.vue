<script lang="ts" setup>
import type { ClassGroup, ClassRosterResponse } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { YearMoveChoice } from "~/utils/yearMove";

/** The learners of one class, to decide differently for some of them. */
const { institutionId, classGroup, targets, classChoice } = defineProps<{
  institutionId: string;
  classGroup: ClassGroup;
  /** Classes of the new year. */
  targets: ClassGroup[];
  /** What the rest of the class does, in words. */
  classChoice: string;
}>();

const open = defineModel<boolean>("open", { default: false });
const exceptions = defineModel<Record<string, YearMoveChoice>>("exceptions", { required: true });

const { t } = useI18n();
const AS_CLASS = "class";

const { data, status, error, refresh } = useFetch<ClassRosterResponse>("/api/learners/roster", {
  method: "GET",
  key: () => `class-roster-${classGroup.id}`,
  query: {
    institution_id: computed(() => institutionId),
    class_group_id: computed(() => classGroup.id),
  },
  lazy: true,
});

const learners = computed(() => data.value?.data.learners ?? []);

const items = computed<SelectMenuItem[][]>(() => {
  const sameLevel = targets.filter(item => item.level_id === classGroup.level_id);
  const others = targets.filter(item => item.level_id !== classGroup.level_id);
  return [
    [
      {
        label: t("learners.yearMove.choices.class", { choice: classChoice }),
        value: AS_CLASS,
      },
      {
        label: t("learners.yearMove.choices.later"),
        value: "later",
      },
      {
        label: t("learners.yearMove.choices.graduated"),
        value: "graduated",
      },
    ],
    sameLevel.map(item => ({
      label: t("learners.yearMove.choices.repeated", { name: item.name }),
      value: `repeated:${item.id}`,
    })),
    others.map(item => ({
      label: t("learners.yearMove.choices.promoted", { name: item.name }),
      value: `promoted:${item.id}`,
    })),
  ].filter(group => group.length > 0);
});

function choose(learnerId: string, value: string) {
  const { [learnerId]: _, ...others } = exceptions.value;
  exceptions.value = value === AS_CLASS
    ? others
    : { ...others, [learnerId]: value as YearMoveChoice };
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('learners.roster.title', { name: classGroup.name })"
    :description="t('learners.yearMove.exceptionsHelp')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <SettingsSkeleton
        v-if="status === 'pending' && !data"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error"
        :title="t('learners.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <ul
        v-else
        class="divide-y divide-default"
      >
        <li
          v-for="learner in learners"
          :key="learner.learner_id"
          class="grid items-center gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_18rem]"
        >
          <div class="flex min-w-0 items-center gap-3">
            <LearnersAvatar
              :learner-id="learner.learner_id"
              :name="learnerFullName(learner)"
              :version="learner.photo_version"
            />

            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-highlighted">
                {{ learnerDisplayName(learner) }}
              </p>

              <p class="truncate text-xs text-muted">
                {{ learner.admission_number }}
              </p>
            </div>
          </div>

          <USelectMenu
            :model-value="exceptions[learner.learner_id] ?? AS_CLASS"
            :items="items"
            value-key="value"
            :aria-label="t('learners.yearMove.choiceFor', { name: learnerFullName(learner) })"
            class="w-full"
            @update:model-value="choose(learner.learner_id, String($event))"
          />
        </li>
      </ul>
    </template>

    <template #footer>
      <div class="flex w-full justify-end">
        <UButton
          :label="t('learners.yearMove.done')"
          @click="open = false"
        />
      </div>
    </template>
  </USlideover>
</template>
