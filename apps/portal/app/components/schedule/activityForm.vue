<script lang="ts" setup>
import type { Activity, ActivityAudience, ActivityCategory, ClassGroup } from "@athena/contracts";
import type { RadioGroupItem, SelectMenuItem } from "@nuxt/ui";
import { activityAudienceSchema, activityCategorySchema, addDays } from "@athena/contracts";

const { institutionId, date, activity = null } = defineProps<{
  institutionId: string;
  /** The day a new activity starts on. */
  date: string;
  activity?: Activity | null;
}>();

const emit = defineEmits<{ saved: [activity: Activity] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

const WHOLE_SCHOOL = "all";

interface ActivityState {
  title: string;
  category: ActivityCategory;
  audience: ActivityAudience;
  startsOn: string;
  endsOn: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  location: string;
  classId: string;
  repeats: boolean;
  repeatUntil: string;
  description: string;
}

function defaults(): ActivityState {
  return {
    title: activity?.title ?? "",
    category: activity?.category ?? "other",
    audience: activity?.audience ?? "everyone",
    startsOn: activity?.starts_on ?? date,
    endsOn: activity?.ends_on ?? date,
    allDay: !activity?.starts_at,
    startsAt: activity?.starts_at ?? "09:00",
    endsAt: activity?.ends_at ?? "10:00",
    location: activity?.location ?? "",
    classId: activity?.class_group_id ?? WHOLE_SCHOOL,
    repeats: Boolean(activity?.repeat_until),
    repeatUntil: activity?.repeat_until ?? "",
    description: activity?.description ?? "",
  };
}

const state = reactive<ActivityState>(defaults());
watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});
// Moving the start keeps the length, so the end never falls before it.
watch(() => state.startsOn, (next) => {
  if (next && (!state.endsOn || state.endsOn < next)) state.endsOn = next;
});
watch(() => state.repeats, (value) => {
  if (value && !state.repeatUntil && state.endsOn) state.repeatUntil = addDays(state.endsOn, 7 * 4);
});

const { data: classData } = useFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  method: "GET",
  key: () => `schedule-classes-${institutionId}`,
  query: {
    institution_id: computed(() => institutionId),
  },
  lazy: true,
});
const classItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("schedule.activity.wholeSchool"),
    value: WHOLE_SCHOOL,
  },
  ...(classData.value?.data ?? [])
    .filter(item => item.status === "active" || item.id === activity?.class_group_id)
    .map(item => ({ label: item.name, value: item.id })),
]);
const categoryItems = computed<SelectMenuItem[]>(() =>
  activityCategorySchema.options.map(value => ({
    label: t(`schedule.categories.${value}`),
    value,
    icon: activityCategoryUi[value].icon,
  })));
const audienceItems = computed<RadioGroupItem[]>(() =>
  activityAudienceSchema.options.map(value => ({
    label: t(`schedule.audiences.${value}`),
    value,
  })));

const problem = computed<string>(() => {
  if (state.startsOn && state.endsOn && state.endsOn < state.startsOn) return t("schedule.activity.endBeforeStart");
  if (!state.allDay && state.startsOn === state.endsOn && state.endsAt <= state.startsAt) {
    return t("schedule.activity.endBeforeStart");
  }
  if (state.repeats && state.repeatUntil && state.repeatUntil <= state.endsOn) return t("schedule.activity.repeatTooShort");
  return "";
});
const ready = computed<boolean>(() =>
  state.title.trim().length > 1
  && Boolean(state.startsOn && state.endsOn)
  && (state.allDay || Boolean(state.startsAt && state.endsAt))
  && (!state.repeats || Boolean(state.repeatUntil))
  && !problem.value);

async function submit() {
  if (activity && !(await confirmSave(activity.title))) return;
  const body = {
    institution_id: institutionId,
    title: state.title,
    category: state.category,
    audience: state.audience,
    starts_on: state.startsOn,
    ends_on: state.endsOn,
    starts_at: state.allDay
      ? null
      : state.startsAt,
    ends_at: state.allDay
      ? null
      : state.endsAt,
    location: state.location,
    class_group_id: state.classId === WHOLE_SCHOOL
      ? null
      : state.classId,
    repeat_until: state.repeats
      ? state.repeatUntil
      : null,
    description: state.description,
  };
  const result = await run(() => (activity
    ? $fetch<{ data: Activity }>(`/api/schedule/activities/${activity.id}`, { method: "PUT", body })
    : $fetch<{ data: Activity }>("/api/schedule/activities", { method: "POST", body })));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="activity ? t('schedule.activity.edit') : t('schedule.activity.add')"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          :label="t('schedule.activity.title')"
          required
        >
          <UInput
            v-model="state.title"
            :placeholder="t('placeholders.activityTitle')"
            :maxlength="140"
            required
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('schedule.activity.category')"
            required
          >
            <USelectMenu
              v-model="state.category"
              :items="categoryItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('schedule.activity.for')"
            required
          >
            <USelectMenu
              v-model="state.classId"
              :placeholder="t('placeholders.choose')"
              :items="classItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('schedule.activity.startsOn')"
            required
          >
            <FormDatePicker
              v-model="state.startsOn"
              required
            />
          </UFormField>

          <UFormField
            :label="t('schedule.activity.endsOn')"
            required
          >
            <FormDatePicker
              v-model="state.endsOn"
              :min="state.startsOn"
              required
            />
          </UFormField>
        </div>

        <div
          v-auto-animate
          class="space-y-4"
        >
          <USwitch
            v-model="state.allDay"
            :label="t('schedule.activity.allDay')"
          />

          <div
            v-if="!state.allDay"
            class="grid gap-4 sm:grid-cols-2"
          >
            <UFormField
              :label="t('schedule.activity.startsAt')"
              required
            >
              <FormTimePicker
                v-model="state.startsAt"
                required
              />
            </UFormField>

            <UFormField
              :label="t('schedule.activity.endsAt')"
              required
            >
              <FormTimePicker
                v-model="state.endsAt"
                required
              />
            </UFormField>
          </div>

          <USwitch
            v-model="state.repeats"
            :label="t('schedule.activity.repeats')"
          />

          <UFormField
            v-if="state.repeats"
            :label="t('schedule.activity.repeatUntil')"
            required
          >
            <FormDatePicker
              v-model="state.repeatUntil"
              :min="state.endsOn"
              required
            />
          </UFormField>

          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />
        </div>

        <UFormField :label="t('schedule.activity.location')">
          <UInput
            v-model="state.location"
            :placeholder="t('placeholders.location')"
            :maxlength="140"
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t('schedule.activity.description')">
          <UTextarea
            v-model="state.description"
            :placeholder="t('placeholders.activityAbout')"
            :maxlength="1000"
            :rows="2"
            autoresize
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('schedule.activity.audience')"
          :help="t('schedule.activity.audienceHelp')"
          required
        >
          <URadioGroup
            v-model="state.audience"
            :items="audienceItems"
            orientation="horizontal"
          />
        </UFormField>

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="activity ? t('common.save') : t('common.add')"
            :loading="pending"
            :disabled="!ready"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
