<script lang="ts" setup>
import type {
  AcademicYear,
  ClassGroup,
  CurrentEnrolment,
  EnrolmentEndStatus,
  Learner,
  LearnerResponse,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { enrolmentEndStatusSchema } from "@athena/contracts";

export type EnrolmentAction = "enrol" | "move" | "end";

const { learner, action, enrolment = null, years, classes } = defineProps<{
  learner: Learner;
  action: EnrolmentAction;
  /** The enrolment to move or end. */
  enrolment?: CurrentEnrolment | null;
  years: AcademicYear[];
  classes: ClassGroup[];
}>();

const emit = defineEmits<{
  saved: [learner: Learner];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const terms = useAcademicTerms();
const save = useSaveRequest();

const classGroupId = ref<string>("");
const date = ref<string>(todayIsoDate());
const outcome = ref<EnrolmentEndStatus>("completed");
const reason = ref<string>("");
const overrideCapacity = ref<boolean>(false);
const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const fullClass = ref<boolean>(false);

watch(open, (value) => {
  if (!value) return;
  classGroupId.value = "";
  date.value = todayIsoDate();
  outcome.value = "completed";
  reason.value = "";
  overrideCapacity.value = false;
  fullClass.value = false;
  errorMessage.value = "";
}, { immediate: true });

const openYears = computed<Map<string, string>>(() =>
  new Map(years.filter(year => year.status !== "closed").map(year => [year.id, year.name])));

/** Enrol: classes of any open year; move: other classes of the same year. */
const classItems = computed<SelectMenuItem[]>(() =>
  classes
    .filter(item => item.status === "active" && openYears.value.has(item.academic_year_id))
    .filter(item => action !== "move" || (item.academic_year_id === enrolment?.academic_year_id && item.id !== enrolment?.class_group_id))
    .map(item => ({
      label: action === "move"
        ? item.name
        : `${item.name} · ${openYears.value.get(item.academic_year_id)}`,
      value: item.id,
    })),
);

const outcomeItems = computed<SelectMenuItem[]>(() =>
  enrolmentEndStatusSchema.options.map(value => ({
    label: t(`learners.enrolmentStatuses.${value}`),
    value,
  })),
);

const title = computed<string>(() => {
  if (action === "enrol") {
    return t("learners.enrolment.enrolTitle", {
      class: terms.value.class.toLowerCase(),
    });
  }
  if (action === "move") {
    return t("learners.enrolment.moveTitle", {
      class: terms.value.class.toLowerCase(),
    });
  }
  return t("learners.enrolment.endTitle");
});

async function submit() {
  if (action !== "enrol" && !enrolment) return;
  pending.value = true;
  errorMessage.value = "";
  const base = `/api/learners/${learner.id}/enrolments`;
  const placement = { class_group_id: classGroupId.value, override_capacity: overrideCapacity.value };
  const request = action === "enrol"
    ? {
        path: base,
        body: { ...placement, enrolled_on: date.value || null },
      }
    : action === "move"
      ? {
          path: `${base}/${enrolment!.id}/move`,
          body: { ...placement, moved_on: date.value || null, reason: reason.value },
        }
      : {
          path: `${base}/${enrolment!.id}/end`,
          body: { status: outcome.value, left_on: date.value || null, reason: reason.value },
        };
  try {
    const saved = await save.submit<LearnerResponse>(`place:${learner.id}`, {
      ...request,
      action: "learner_class",
      method: "POST",
      institution_id: learner.institution_id,
      learner_id: learner.id,
      name: learnerFullName(learner),
      detail: action === "end"
        ? t(`learners.enrolmentStatuses.${outcome.value}`)
        : classes.find(item => item.id === classGroupId.value)?.name ?? "",
      open: `/learners/${learner.id}`,
    });
    if (saved.state === "refused") {
      fullClass.value = saved.code === "CLASS_FULL";
      errorMessage.value = saved.description;
      return;
    }
    emit("saved", saved.state === "sent" && saved.result
      ? saved.result.data
      : learner);
    open.value = false;
  }
  catch (error) {
    fullClass.value = errorCode(error) === "CLASS_FULL";
    errorMessage.value = messageFromError(error, t("learners.saveError"));
  }
  finally {
    pending.value = false;
  }
}

function errorCode(error: unknown): string | undefined {
  const value = (error as { data?: { statusText?: unknown } })?.data?.statusText;
  return typeof value === "string"
    ? value
    : undefined;
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="enrolment ? `${learnerFullName(learner)} · ${enrolment.class_name}` : learnerFullName(learner)"
  >
    <template #body>
      <UForm
        :state="{ classGroupId, date, outcome, reason }"
        class="space-y-4"
        @submit="submit"
      >
        <UFormField
          v-if="action !== 'end'"
          :label="terms.class"
          required
        >
          <USelectMenu
            v-model="classGroupId"
            :items="classItems"
            value-key="value"
            :placeholder="t('learners.enrolment.chooseClass', { class: terms.class.toLowerCase() })"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-else
          :label="t('learners.enrolment.outcome')"
          required
        >
          <USelectMenu
            v-model="outcome"
            :placeholder="t('placeholders.choose')"
            :items="outcomeItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField :label="t(`learners.enrolment.date.${action}`)">
          <FormDatePicker
            v-model="date"
            clearable
          />
        </UFormField>

        <UFormField
          v-if="action !== 'enrol'"
          :label="t('learners.enrolment.reason')"
        >
          <UTextarea
            v-model="reason"
            :placeholder="t('placeholders.moveReason')"
            :maxlength="500"
            :rows="2"
            autoresize
            class="w-full"
          />
        </UFormField>

        <div v-auto-animate>
          <UAlert
            v-if="errorMessage"
            key="error"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="errorMessage"
          />
        </div>

        <UCheckbox
          v-if="fullClass || overrideCapacity"
          v-model="overrideCapacity"
          :label="t('learners.form.overrideCapacity')"
        />

        <div class="flex justify-end gap-2 pt-2">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t(`learners.enrolment.submit.${action}`)"
            :disabled="action !== 'end' && !classGroupId"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
