<script lang="ts" setup>
import type {
  AcademicYear,
  ClassGroup,
  ClassStatus,
  EducationLevel,
  Institution,
  Programme,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { BatchField, BatchValue } from "~/utils/batchRows";
import { classStatusSchema } from "@athena/contracts";

const {
  institution,
  years,
  levels,
  programmes,
  classGroup = null,
  classes = [],
  defaultYearId = null,
} = defineProps<{
  institution: Institution;
  years: AcademicYear[];
  levels: EducationLevel[];
  programmes: Programme[];
  classGroup?: ClassGroup | null;
  /** The classes on the page, to spot codes already used in the year. */
  classes?: ClassGroup[];
  defaultYearId?: string | null;
}>();

const emit = defineEmits<{
  saved: [academicYearId: string];
}>();

const open = defineModel<boolean>("open", { default: false });

/** Reka UI selects cannot hold an empty value, so "none" stands for null. */
const NONE = "none";

interface ClassState {
  academicYearId: string;
  levelId: string;
  programmeId: string;
  campusId: string;
  code: string;
  name: string;
  capacity: number | null;
  room: string;
  status: ClassStatus;
}

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

function defaults(): ClassState {
  const openYears = years.filter(year => year.status !== "closed");
  return {
    academicYearId: classGroup?.academic_year_id ?? defaultYearId ?? openYears[0]?.id ?? "",
    levelId: classGroup?.level_id ?? NONE,
    programmeId: classGroup?.programme_id ?? NONE,
    campusId: classGroup?.campus_id ?? institution.campuses.find(campus => campus.is_main)?.id ?? NONE,
    code: classGroup?.code ?? "",
    name: classGroup?.name ?? "",
    capacity: classGroup?.capacity ?? null,
    room: classGroup?.room ?? "",
    status: classGroup?.status ?? "active",
  };
}

const state = reactive<ClassState>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const yearItems = computed<SelectMenuItem[]>(() =>
  years
    .filter(year => year.status !== "closed" || year.id === classGroup?.academic_year_id)
    .map(year => ({ label: year.name, value: year.id })),
);

function withNone(items: SelectMenuItem[]): SelectMenuItem[] {
  return [
    {
      label: t("common.none"),
      value: NONE,
    },
    ...items,
  ];
}

const levelItems = computed<SelectMenuItem[]>(() => withNone(
  levels
    .filter(level => level.is_active || level.id === classGroup?.level_id)
    .map(level => ({ label: level.name, value: level.id })),
));

const programmeItems = computed<SelectMenuItem[]>(() => withNone(
  programmes
    .filter(programme => programme.status !== "archived" || programme.id === classGroup?.programme_id)
    .map(programme => ({ label: programme.name, value: programme.id })),
));

const campusItems = computed<SelectMenuItem[]>(() => withNone(
  institution.campuses.map(campus => ({ label: campus.name, value: campus.id })),
));

const statusItems = computed<SelectMenuItem[]>(() =>
  classStatusSchema.options.map(value => ({
    label: t(`academics.classes.statuses.${value}`),
    value,
  })),
);

function orNull(value: string): string | null {
  return value === NONE
    ? null
    : value;
}

async function submit() {
  if (!classGroup || !(await confirmSave(classGroup.name))) return;
  const body = {
    academic_year_id: state.academicYearId,
    level_id: orNull(state.levelId),
    programme_id: orNull(state.programmeId),
    campus_id: orNull(state.campusId),
    code: state.code,
    name: state.name,
    capacity: state.capacity,
    room: state.room,
    status: state.status,
  };
  const result = await run(() =>
    $fetch<{ data: ClassGroup }>(`/api/academics/classes/${classGroup.id}`, { method: "PUT", body }));
  if (result) {
    emit("saved", state.academicYearId);
    open.value = false;
  }
}

const takenCodes = computed<string[]>(() =>
  classes.filter(item => item.academic_year_id === state.academicYearId).map(item => item.code));

const roomItems = computed<string[]>(() => mergeSuggestions(classes.map(item => item.room)));

const fields = computed<BatchField[]>(() => [
  {
    key: "level",
    label: terms.value.level,
    type: "select",
    items: levelItems.value,
    initial: NONE,
    width: "11rem",
  },
  {
    key: "code",
    label: t("academics.classes.form.code"),
    placeholder: t("academics.classes.form.codeHint"),
    required: true,
    maxlength: 24,
    width: "8rem",
  },
  {
    key: "name",
    label: t("academics.classes.form.name"),
    placeholder: t("placeholders.className"),
    required: true,
    maxlength: 80,
  },
  {
    key: "capacity",
    label: t("academics.classes.form.capacity"),
    type: "number",
    placeholder: t("placeholders.capacity"),
    min: 1,
    max: 2000,
    width: "6rem",
  },
  {
    key: "room",
    type: "suggest",
    suggestions: roomItems.value,
    label: t("academics.classes.form.room"),
    placeholder: t("placeholders.room"),
    maxlength: 40,
    width: "8rem",
  },
]);

async function addAll(rows: Record<string, BatchValue>[]) {
  const result = await run(() => $fetch<{ data: ClassGroup[] }>("/api/academics/classes", {
    method: "POST",
    body: {
      institution_id: institution.id,
      items: rows.map(row => ({
        academic_year_id: state.academicYearId,
        level_id: orNull(String(row["level"])),
        programme_id: orNull(state.programmeId),
        campus_id: orNull(state.campusId),
        code: row["code"],
        name: row["name"],
        capacity: row["capacity"],
        room: row["room"],
      })),
    },
  }));
  if (result) {
    emit("saved", state.academicYearId);
    open.value = false;
  }
}
</script>

<template>
  <FormBatchModal
    v-if="!classGroup"
    v-model:open="open"
    :title="`${t('academics.classes.add')} · ${terms.classes}`"
    :draft="`classes:${institution.id}`"
    :fields="fields"
    :taken="takenCodes"
    :pending="pending"
    :disabled="!state.academicYearId"
    @save="addAll"
  >
    <template #shared>
      <div class="grid gap-4 sm:grid-cols-3">
        <UFormField
          :label="t('academics.classes.form.year')"
          name="academicYearId"
          required
        >
          <USelectMenu
            v-model="state.academicYearId"
            :items="yearItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="programmes.length > 0"
          :label="t('academics.classes.form.programme')"
          name="programmeId"
        >
          <USelectMenu
            v-model="state.programmeId"
            :items="programmeItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <UFormField
          v-if="institution.campuses.length > 1"
          :label="t('academics.classes.form.campus')"
          name="campusId"
        >
          <USelectMenu
            v-model="state.campusId"
            :items="campusItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>
      </div>
    </template>
  </FormBatchModal>

  <UModal
    v-else
    v-model:open="open"
    :title="`${t('academics.classes.edit')} · ${classGroup.name}`"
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
            :label="t('academics.classes.form.year')"
            name="academicYearId"
            required
          >
            <USelectMenu
              v-model="state.academicYearId"
              :items="yearItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="terms.level"
            name="levelId"
          >
            <USelectMenu
              v-model="state.levelId"
              :items="levelItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.classes.form.code')"
            name="code"
            required
          >
            <UInput
              v-model="state.code"
              :maxlength="24"
              :placeholder="t('academics.classes.form.codeHint')"
              required
              class="w-full uppercase"
            />
          </UFormField>

          <UFormField
            :label="t('academics.classes.form.name')"
            name="name"
            required
          >
            <UInput
              v-model="state.name"
              :placeholder="t('placeholders.className')"
              :maxlength="80"
              required
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="programmes.length > 0"
            :label="t('academics.classes.form.programme')"
            name="programmeId"
          >
            <USelectMenu
              v-model="state.programmeId"
              :items="programmeItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            v-if="institution.campuses.length > 1"
            :label="t('academics.classes.form.campus')"
            name="campusId"
          >
            <USelectMenu
              v-model="state.campusId"
              :items="campusItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.classes.form.capacity')"
            name="capacity"
          >
            <UInputNumber
              v-model="state.capacity"
              :placeholder="t('placeholders.capacity')"
              :min="1"
              :max="2000"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('academics.classes.form.room')"
            name="room"
          >
            <FormSuggestInput
              v-model="state.room"
              :suggestions="roomItems"
              :placeholder="t('placeholders.room')"
              :maxlength="40"
            />
          </UFormField>

          <UFormField
            v-if="classGroup"
            :label="t('academics.classes.form.status')"
            name="status"
            required
          >
            <USelectMenu
              v-model="state.status"
              :items="statusItems"
              value-key="value"
              class="w-full"
            />
          </UFormField>
        </div>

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
            :disabled="!state.academicYearId"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
