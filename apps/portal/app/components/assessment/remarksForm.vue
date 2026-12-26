<script lang="ts" setup>
import type { ReportRemarks } from "@athena/contracts";
import { REPORT_REMARK_LIMITS } from "@athena/contracts";

const { institutionId, learnerId, periodId, remarks, canEditHead } = defineProps<{
  institutionId: string;
  learnerId: string;
  periodId: string;
  remarks: ReportRemarks;
  canEditHead: boolean;
}>();

const emit = defineEmits<{
  saved: [remarks: ReportRemarks];
}>();

const open = defineModel<boolean>("open", { default: false });

type State = {
  conduct: string;
  interest: string;
  classTeacherRemark: string;
  headTeacherRemark: string;
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

function defaults(): State {
  return {
    conduct: remarks.conduct ?? "",
    interest: remarks.interest ?? "",
    classTeacherRemark: remarks.class_teacher_remark ?? "",
    headTeacherRemark: remarks.head_teacher_remark ?? "",
  };
}

const state = reactive<State>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const fields = computed(() => [
  {
    key: "conduct" as const,
    label: t("assessment.report.conduct"),
    max: REPORT_REMARK_LIMITS.conduct,
    rows: 1,
    show: true,
  },
  {
    key: "interest" as const,
    label: t("assessment.report.interest"),
    max: REPORT_REMARK_LIMITS.interest,
    rows: 1,
    show: true,
  },
  {
    key: "classTeacherRemark" as const,
    label: t("assessment.report.classTeacherRemark"),
    max: REPORT_REMARK_LIMITS.class_teacher_remark,
    rows: 3,
    show: true,
  },
  {
    key: "headTeacherRemark" as const,
    label: t("assessment.report.headTeacherRemark"),
    max: REPORT_REMARK_LIMITS.head_teacher_remark,
    rows: 3,
    show: canEditHead,
  },
].filter(field => field.show));

async function submit() {
  if (!(await confirmSave(t("confirm.names.remarks")))) return;
  const result = await run(() => $fetch<{ data: ReportRemarks }>("/api/assessment/reports/remarks", {
    method: "PUT",
    body: {
      institution_id: institutionId,
      learner_id: learnerId,
      academic_period_id: periodId,
      conduct: state.conduct,
      interest: state.interest,
      class_teacher_remark: state.classTeacherRemark,
      head_teacher_remark: state.headTeacherRemark,
    },
  }));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('assessment.report.editRemarks')"
    :description="t('assessment.report.editRemarksHint')"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UFormField
          v-for="field in fields"
          :key="field.key"
          :label="field.label"
          :hint="`${state[field.key].length}/${field.max}`"
          :name="field.key"
        >
          <UTextarea
            v-model="state[field.key]"
            :placeholder="t('placeholders.remark')"
            :rows="field.rows"
            :maxlength="field.max"
            autoresize
            class="w-full"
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
            :label="t('common.save')"
            :loading="pending"
          />
        </div>
      </UForm>
    </template>
  </USlideover>
</template>
