<script lang="ts" setup>
import type { Application, ClassGroup, GuardianMatch, GuardianMatchListResponse, Institution, Residency } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { localDate } from "@athena/contracts";

const { application, institution } = defineProps<{
  application: Application;
  institution: Institution;
}>();

const emit = defineEmits<{ saved: [application: Application] }>();
const open = defineModel<boolean>("open", { default: false });

const NONE = "none";
const { t } = useI18n();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { run, pending } = useApiAction();

const state = reactive<{ admissionDate: string; residency: Residency; classId: string; guardianId: string; override: boolean }>({
  admissionDate: "",
  residency: "day",
  classId: NONE,
  guardianId: NONE,
  override: false,
});
const classes = ref<ClassGroup[]>([]);
const matches = ref<GuardianMatch[]>([]);

watch(open, async (value) => {
  if (!value) return;
  Object.assign(state, {
    admissionDate: localDate(institution.timezone),
    residency: application.residency,
    classId: NONE,
    guardianId: NONE,
    override: false,
  });
  const [classResult, matchResult] = await Promise.allSettled([
    $fetch<{ data: ClassGroup[] }>("/api/academics/classes", {
      query: { institution_id: institution.id },
    }),
    can("learners.view")
      ? $fetch<GuardianMatchListResponse>("/api/learners/guardians/lookup", {
          query: { phone: application.guardian_phone },
        })
      : Promise.resolve({ data: [] }),
  ]);
  classes.value = classResult.status === "fulfilled"
    ? classResult.value.data
    : [];
  matches.value = matchResult.status === "fulfilled"
    ? matchResult.value.data
    : [];
}, { immediate: true });

const classItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("applications.enrol.noClass"),
    value: NONE,
  },
  ...classes.value
    .filter(item => item.academic_year_id === application.academic_year_id
      && item.level_id === application.level_id && item.status === "active")
    .map(item => ({ label: item.name, value: item.id })),
]);
const residencyItems = computed(() => [
  {
    label: t("applications.form.day"),
    value: "day",
  },
  {
    label: t("applications.form.boarding"),
    value: "boarding",
  },
]);
const guardianItems = computed(() => [
  {
    label: t("applications.enrol.newGuardian", { name: application.guardian_name }),
    value: NONE,
  },
  ...matches.value.map(item => ({
    label: `${item.first_name} ${item.last_name}`,
    description: item.learners.map(learner => learner.name).join(", "),
    value: item.id,
  })),
]);

async function submit() {
  const result = await run(() => $fetch<{ data: Application }>(`/api/applications/${application.id}/enrol`, {
    method: "POST",
    body: {
      institution_id: institution.id,
      admission_date: state.admissionDate,
      residency: state.residency,
      guardian_id: state.guardianId === NONE
        ? null
        : state.guardianId,
      class_group_id: state.classId === NONE
        ? null
        : state.classId,
      override_capacity: state.override,
    },
  }));
  if (result) {
    open.value = false;
    emit("saved", result.data);
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('applications.enrol.title', { name: application.first_name })"
    :description="t('applications.enrol.description')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('applications.enrol.date')"
            name="admissionDate"
            required
          >
            <FormDatePicker
              v-model="state.admissionDate"
              :aria-label="t('applications.enrol.date')"
            />
          </UFormField>

          <UFormField
            :label="terms.class"
            name="classId"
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
            :label="t('applications.form.residency')"
            name="residency"
            required
          >
            <URadioGroup
              v-model="state.residency"
              :items="residencyItems"
              variant="card"
              size="sm"
              :ui="{ fieldset: 'grid grid-cols-2 gap-2' }"
            />
          </UFormField>

          <div
            v-if="state.classId !== NONE"
            class="flex items-end pb-1.5"
          >
            <USwitch
              v-model="state.override"
              :label="t('applications.enrol.override')"
            />
          </div>
        </div>

        <UFormField
          v-if="matches.length > 0"
          :label="t('applications.enrol.guardian')"
          :description="t('applications.enrol.guardianHint')"
          name="guardianId"
          required
          class="border-t border-default pt-4"
        >
          <URadioGroup
            v-model="state.guardianId"
            :items="guardianItems"
            variant="card"
            size="sm"
            :ui="{ fieldset: 'grid grid-cols-1 gap-2.5 sm:grid-cols-2' }"
          />
        </UFormField>

        <div class="flex justify-end gap-2 border-t border-default pt-4">
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            :label="t('applications.enrol.action')"
            :loading="pending"
            :disabled="!state.admissionDate"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
