<script lang="ts" setup>
import type { Mark } from "@athena/contracts";
import type { MarksQueued, RegisterQueued } from "~/composables/useOffline";
import type { ScoreMark } from "~/lib/device/marksChange";
import { resolveSheet } from "~/lib/device/sheetChange";

/** Two people marked the same learner differently: a person says which mark is right. */
const { change, name } = defineProps<{
  change: RegisterQueued | MarksQueued;
  name: string;
}>();
const open = defineModel<boolean>("open", { required: true });

const { t, locale } = useI18n();
const { resolve } = useOffline();

const choices = ref<Record<string, "mine" | "theirs">>({});
const reason = ref<string>("");
const saving = ref<boolean>(false);

const learners = computed<{ learner_id: string; name: string; mine: string; theirs: string }[]>(() => (change.kind === "marks"
  ? change.conflict?.learners.map(item => ({
      ...item,
      mine: describeScore(item.mine),
      theirs: describeScore(item.theirs),
    }))
  : change.conflict?.learners.map(item => ({
      ...item,
      mine: describe(item.mine),
      theirs: describe(item.theirs),
    }))) ?? []);
const complete = computed<boolean>(() => learners.value.every(learner => choices.value[learner.learner_id]));
/** What was submitted or published only changes with a reason. */
const needsReason = computed<boolean>(() => Boolean(change.conflict?.submitted)
  && Object.values(choices.value).includes("mine"));

function describe(mark: Mark | null): string {
  if (!mark) return t("offline.conflict.noMark");
  return [
    t(`attendance.statuses.${mark.status}`),
    ...(mark.reason
      ? [
          t(`attendance.reasons.${mark.reason}`),
        ]
      : []),
    ...(mark.note
      ? [mark.note]
      : []),
  ].join(" · ");
}

function describeScore(mark: ScoreMark | null): string {
  if (!mark || (mark.score === null && mark.flag === null)) return t("offline.conflict.noMark");
  return [
    mark.flag
      ? t(`assessment.flags.${mark.flag}`)
      : formatScore(mark.score, locale.value, 2),
    ...(mark.comment
      ? [mark.comment]
      : []),
  ].join(" · ");
}

function options(learner: (typeof learners.value)[number]) {
  return [
    {
      value: "mine",
      label: t("offline.conflict.mine"),
      description: learner.mine,
    },
    {
      value: "theirs",
      label: t("offline.conflict.theirs"),
      description: learner.theirs,
    },
  ];
}

async function save() {
  if (!change.conflict || !complete.value || (needsReason.value && !reason.value.trim())) return;
  saving.value = true;
  const keepMine = new Set(Object.entries(choices.value).filter(([, choice]) => choice === "mine").map(([id]) => id));
  const because = needsReason.value
    ? reason.value.trim()
    : null;
  try {
    await resolve(change.id, change.kind === "marks"
      ? resolveSheet(toRaw(change.payload), toRaw(change.conflict), keepMine, because)
      : resolveSheet(toRaw(change.payload), toRaw(change.conflict), keepMine, because));
    open.value = false;
  }
  finally {
    saving.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('offline.conflict.title')"
    :description="t('offline.conflict.description', { name })"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="{ choices, reason }"
        class="space-y-6"
        @submit="save"
      >
        <UFormField
          v-for="learner in learners"
          :key="learner.learner_id"
          :label="learner.name"
          required
        >
          <URadioGroup
            :model-value="choices[learner.learner_id]"
            :items="options(learner)"
            variant="card"
            orientation="horizontal"
            :ui="{ fieldset: 'grid gap-3 sm:grid-cols-2' }"
            @update:model-value="choices[learner.learner_id] = $event as 'mine' | 'theirs'"
          />
        </UFormField>

        <UFormField
          v-if="needsReason"
          :label="t('offline.conflict.reason')"
          name="reason"
          required
        >
          <UInput
            v-model="reason"
            :placeholder="t(change.kind === 'marks' ? 'placeholders.markCorrection' : 'placeholders.correctionReason')"
            :maxlength="300"
            class="w-full"
          />
        </UFormField>

        <div class="flex justify-end gap-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('offline.conflict.action')"
            :loading="saving"
            :disabled="!complete || (needsReason && !reason.trim())"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
