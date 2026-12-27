<script lang="ts" setup>
import type { CatalogStatus, Course } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { catalogStatusSchema } from "@athena/contracts";

const { institutionId, course = null, codes = [], departments = [] } = defineProps<{
  institutionId: string;
  course?: Course | null;
  /** Codes already used. */
  codes?: string[];
  /** Departments the school has already. */
  departments?: (string | null)[];
}>();

const emit = defineEmits<{
  saved: [];
}>();

const open = defineModel<boolean>("open", { default: false });

interface CourseState {
  code: string;
  name: string;
  description: string;
  department: string;
  credits: number | null;
  status: CatalogStatus;
}

const { t } = useI18n();
const optionWords = useOptionWords();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

function defaults(): CourseState {
  return {
    code: course?.code ?? "",
    name: course?.name ?? "",
    description: course?.description ?? "",
    department: course?.department ?? "",
    credits: course?.credits ?? null,
    status: course?.status ?? "active",
  };
}

const state = reactive<CourseState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const statusItems = computed<SelectMenuItem[]>(() =>
  catalogStatusSchema.options.map(value => ({
    label: t(`academics.catalogStatus.${value}`),
    value,
  })),
);

async function submit() {
  if (!course || !(await confirmSave(course.name))) return;
  const body = {
    code: state.code,
    name: state.name,
    description: state.description,
    department: state.department,
    credits: state.credits,
    status: state.status,
  };
  const result = await run(() =>
    $fetch<{ data: Course }>(`/api/academics/courses/${course.id}`, { method: "PUT", body }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}

const departmentItems = computed<string[]>(() => mergeSuggestions(departments, optionWords("departments")));

const fields = computed<BatchField[]>(() => [
  {
    key: "code",
    label: t("academics.subjects.form.code"),
    placeholder: t("academics.subjects.form.codeHint"),
    required: true,
    maxlength: 24,
    width: "8rem",
  },
  {
    key: "name",
    label: t("academics.subjects.form.name"),
    placeholder: t("placeholders.subject"),
    required: true,
    maxlength: 160,
  },
  {
    key: "department",
    type: "suggest",
    suggestions: departmentItems.value,
    label: t("academics.subjects.form.department"),
    placeholder: t("placeholders.department"),
    maxlength: 80,
    width: "12rem",
  },
  {
    key: "credits",
    label: t("academics.subjects.form.credits"),
    type: "number",
    placeholder: t("placeholders.credits"),
    min: 0,
    max: 999,
    step: 0.5,
    width: "6rem",
  },
]);

async function addAll(rows: Record<string, BatchValue>[]) {
  const result = await run(() => $fetch<{ data: Course[] }>("/api/academics/courses", {
    method: "POST",
    body: {
      institution_id: institutionId,
      items: rows.map(row => ({
        code: row["code"],
        name: row["name"],
        department: row["department"],
        credits: row["credits"],
      })),
    },
  }));
  if (result) {
    emit("saved");
    open.value = false;
  }
}
</script>

<template>
  <FormBatchModal
    v-if="!course"
    v-model:open="open"
    :title="`${t('academics.subjects.add')} · ${terms.courses}`"
    :draft="`courses:${institutionId}`"
    :fields="fields"
    :taken="codes"
    :pending="pending"
    @save="addAll"
  />

  <UModal
    v-else
    v-model:open="open"
    :title="`${t('academics.subjects.edit')} · ${course.name}`"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <div class="grid gap-4 sm:grid-cols-[9rem_1fr]">
          <UFormField
            :label="t('academics.subjects.form.code')"
            name="code"
            required
          >
            <UInput
              v-model="state.code"
              :maxlength="24"
              :placeholder="t('academics.subjects.form.codeHint')"
              required
              class="w-full uppercase"
            />
          </UFormField>

          <UFormField
            :label="t('academics.subjects.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.subject')"
              :minlength="2"
              :maxlength="160"
              required
              class="w-full"
            />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <UFormField
            :label="t('academics.subjects.form.department')"
            name="department"
          >
            <FormSuggestInput
              v-model="state.department"
              :suggestions="departmentItems"
              :placeholder="t('placeholders.department')"
              :maxlength="80"
            />
          </UFormField>

          <UFormField
            :label="t('academics.subjects.form.credits')"
            name="credits"
          >
            <UInputNumber
              v-model="state.credits"
              :placeholder="t('placeholders.credits')"
              :min="0"
              :max="999"
              :step="0.5"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('academics.subjects.form.description')"
          name="description"
        >
          <UTextarea
            v-model="state.description"
            :placeholder="t('placeholders.subjectAbout')"
            :maxlength="1000"
            :rows="3"
            autoresize
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('academics.subjects.form.status')"
          name="status"
          required
        >
          <USelectMenu
            v-model="state.status"
            :items="statusItems"
            value-key="value"
            class="w-full sm:w-48"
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
  </UModal>
</template>
