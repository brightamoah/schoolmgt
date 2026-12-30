<script lang="ts" setup>
import type { AcademicYear, ClassGroup, Course, SaveTeacherInput, StaffOption } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

/** What one person can teach, and what they teach in the chosen year. */
const { person, institutionId, year, classes, courses, courseIds, names } = defineProps<{
  person: StaffOption;
  institutionId: string;
  year: AcademicYear | undefined;
  /** The classes of that year. */
  classes: ClassGroup[];
  courses: Course[];
  /** Subjects they can teach now. */
  courseIds: string[];
  names: ReadonlyMap<string, string>;
}>();
const emit = defineEmits<{ saved: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

interface TaughtRow {
  key: number;
  courseId: string | undefined;
  classIds: string[];
}
let nextKey = 0;
const state = reactive<{ courseIds: string[]; classIds: string[]; taught: TaughtRow[] }>({
  courseIds: [],
  classIds: [],
  taught: [],
});

watch(open, (value) => {
  if (!value) return;
  state.courseIds = [...courseIds];
  state.classIds = classes
    .filter(item => item.teachers.some(teacher => teacher.user_id === person.user_id))
    .map(item => item.id);
  const own = classes.flatMap(item => item.subject_teachers
    .filter(teacher => teacher.user_id === person.user_id)
    .map(teacher => ({ classId: item.id, courseId: teacher.course_id })));
  state.taught = [
    ...Map.groupBy(own, item => item.courseId),
  ].map(([courseId, items]) => ({
    key: nextKey++,
    courseId,
    classIds: items.map(item => item.classId),
  }));
}, { immediate: true });

const canChangeYear = computed<boolean>(() => year !== undefined && year.status !== "closed");
const courseItems = computed<SelectMenuItem[]>(() => courses
  .filter(item => item.status !== "archived" || state.courseIds.includes(item.id))
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(item => ({ label: item.name, value: item.id })));

function describe(item: ClassGroup, userId: string | undefined, key: string): SelectMenuItem {
  const other = userId && userId !== person.user_id
    ? names.get(userId)
    : undefined;
  return {
    label: item.name,
    value: item.id,
    description: other
      ? t(key, { name: other })
      : undefined,
  };
}

const shownClasses = (chosen: string[]) => classes.filter(item => item.status === "active" || chosen.includes(item.id));
const classItems = computed<SelectMenuItem[]>(() => shownClasses(state.classIds).map(item =>
  describe(
    item,
    item.teachers.find(teacher => teacher.role === "lead")?.user_id,
    "academics.teachers.form.withLead",
  )));

/** Subjects they can teach come first; each subject has one row. */
function rowCourses(row: TaughtRow): SelectMenuItem[] {
  const taken = new Set(state.taught.filter(other => other.key !== row.key).map(other => other.courseId));
  const free = courseItems.value.filter(item => !taken.has((item as { value: string }).value));
  const can = (item: SelectMenuItem) => state.courseIds.includes((item as { value: string }).value);
  return [
    ...free.filter(can),
    ...free.filter(item => !can(item)),
  ];
}
function rowClasses(row: TaughtRow): SelectMenuItem[] {
  return shownClasses(row.classIds).map(item => describe(
    item,
    item.subject_teachers.find(teacher => teacher.course_id === row.courseId && teacher.user_id !== person.user_id)?.user_id,
    "academics.teachers.form.now",
  ));
}

function addRow() {
  const next = state.courseIds.find(id => !state.taught.some(row => row.courseId === id));
  state.taught.push({ key: nextKey++, courseId: next, classIds: [] });
}

const valid = computed<boolean>(() => state.taught.every(row => row.courseId && row.classIds.length > 0));

async function submit() {
  if (!(await confirmSave(person.name))) return;
  const body: SaveTeacherInput = {
    institution_id: institutionId,
    course_ids: state.courseIds,
    year: year && canChangeYear.value
      ? {
          academic_year_id: year.id,
          class_ids: state.classIds,
          subjects: state.taught.flatMap(row => row.classIds.map(classId => ({
            class_group_id: classId,
            course_id: row.courseId!,
          }))),
        }
      : null,
  };
  const result = await run(() => $fetch(`/api/academics/teachers/${person.user_id}`, { method: "PUT", body }));
  if (!result) return;
  emit("saved");
  open.value = false;
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="person.name"
    :description="t(`roles.${person.role}`)"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-8"
        @submit="submit"
      >
        <UFormField
          :label="t('academics.teachers.form.subjects')"
          :help="t('academics.teachers.form.subjectsHelp')"
        >
          <USelectMenu
            v-model="state.courseIds"
            :items="courseItems"
            value-key="value"
            multiple
            :placeholder="t('placeholders.subjectsTaught')"
            class="w-full"
          />
        </UFormField>

        <UAlert
          v-if="!canChangeYear"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          :title="year ? t('academics.teachers.form.closed') : t('academics.teachers.form.noYear')"
        />

        <template v-else-if="year">
          <UFormField
            :label="t('academics.teachers.form.classes')"
            :help="t('academics.teachers.form.classesHelp')"
          >
            <USelectMenu
              v-model="state.classIds"
              :items="classItems"
              value-key="value"
              multiple
              :placeholder="t('placeholders.classesTaught')"
              class="w-full"
            />
          </UFormField>

          <section class="space-y-4 border-t border-default pt-6">
            <div>
              <h3 class="text-base font-semibold text-highlighted">
                {{ t("academics.teachers.form.year", { year: year.name }) }}
              </h3>

              <p class="text-sm text-muted">
                {{ t("academics.teachers.form.yearHelp") }}
              </p>
            </div>

            <ul
              v-auto-animate
              class="space-y-3"
            >
              <li
                v-for="row in state.taught"
                :key="row.key"
                class="grid grid-cols-[1fr_auto] items-center gap-2 sm:grid-cols-[1fr_1fr_auto]"
              >
                <USelectMenu
                  v-model="row.courseId"
                  :items="rowCourses(row)"
                  value-key="value"
                  :placeholder="terms.course"
                  :aria-label="terms.course"
                  class="w-full"
                />

                <USelectMenu
                  v-model="row.classIds"
                  :items="rowClasses(row)"
                  value-key="value"
                  multiple
                  :placeholder="terms.classes"
                  :aria-label="terms.classes"
                  class="w-full max-sm:col-start-1"
                />

                <UButton
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  :aria-label="t('common.delete')"
                  class="max-sm:col-start-2 max-sm:row-start-1"
                  @click="state.taught = state.taught.filter(item => item.key !== row.key)"
                />
              </li>
            </ul>

            <UButton
              :label="t('academics.teachers.form.addSubject')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="sm"
              :disabled="state.taught.length >= courseItems.length"
              @click="addRow"
            />
          </section>
        </template>

        <div class="flex justify-end gap-2">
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
            :disabled="!valid"
          />
        </div>
      </UForm>
    </template>
  </USlideover>
</template>
