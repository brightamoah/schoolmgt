<script lang="ts" setup>
import type { ClassGroup, ClassTeacher, ClassTeacherRole, Course, StaffOption } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { classTeacherRoleSchema } from "@athena/contracts";

const { classGroup, staff, teachers, teacherSubjects, institutionId } = defineProps<{
  classGroup: ClassGroup;
  institutionId: string;
  /** Everybody, for the names of people assigned earlier. */
  staff: StaffOption[];
  /** Only these can be chosen. */
  teachers: StaffOption[];
  /** The subjects each of them can teach. */
  teacherSubjects: ReadonlyMap<string, ReadonlySet<string>>;
}>();

const emit = defineEmits<{
  saved: [classGroup: ClassGroup];
}>();

const open = defineModel<boolean>("open", { default: false });

interface TeacherRow {
  key: number;
  userId: string | undefined;
  role: ClassTeacherRole;
}

const { t } = useI18n();
const localePath = useLocalePath();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();

interface SubjectRow {
  key: number;
  userId: string | undefined;
  courseIds: string[];
}

const { data: courseData } = useCachedFetch<{ data: Course[] }>(
  "/api/academics/courses",
  {
    key: () => `academic-courses-${institutionId}`,
    query: { institution_id: institutionId },
  },
);

const courseItems = computed<SelectMenuItem[]>(() =>
  (courseData.value?.data ?? [])
    .filter(item => item.status !== "archived")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(item => ({ label: item.name, value: item.id })),
);

let nextKey = 0;
const rows = ref<TeacherRow[]>([]);
const subjectRows = ref<SubjectRow[]>([]);

function reset() {
  rows.value = classGroup.teachers.map(teacher => ({
    key: nextKey++,
    userId: teacher.user_id,
    role: teacher.role,
  }));
  subjectRows.value = [
    ...new Set(classGroup.subject_teachers.map(teacher => teacher.user_id)),
  ].map(userId => ({
    key: nextKey++,
    userId,
    courseIds: classGroup.subject_teachers
      .filter(teacher => teacher.user_id === userId)
      .map(teacher => teacher.course_id),
  }));
}

watch(open, (value) => {
  if (value) reset();
}, { immediate: true });

const roleItems = computed<SelectMenuItem[]>(() =>
  classTeacherRoleSchema.options.map(value => ({
    label: t(`academics.classes.teachers.roles.${value}`),
    value,
  })),
);

function staffItems(row: TeacherRow | SubjectRow, list: (TeacherRow | SubjectRow)[]): SelectMenuItem[] {
  const taken = new Set(list.filter(other => other.key !== row.key).map(other => other.userId));
  const offered = new Set(teachers.map(person => person.user_id));
  return staff
    .filter(person => (offered.has(person.user_id) || person.user_id === row.userId) && !taken.has(person.user_id))
    .map(person => ({
      label: person.name,
      value: person.user_id,
      avatar: personAvatar(person.user_id, person.name),
      description: t(`roles.${person.role}`),
    }));
}

/** Somebody new gets the subjects they can teach and nobody else takes here yet. */
function choosePerson(row: SubjectRow, userId: string) {
  row.userId = userId;
  if (row.courseIds.length > 0) return;
  const taken = new Set(subjectRows.value.flatMap(other => other.courseIds));
  const can = teacherSubjects.get(userId);
  row.courseIds = courseItems.value
    .map(item => (item as { value: string }).value)
    .filter(id => can?.has(id) && !taken.has(id));
}

function addRow() {
  const hasLead = rows.value.some(row => row.role === "lead");
  rows.value.push({
    key: nextKey++,
    userId: undefined,
    role: hasLead
      ? "co_teacher"
      : "lead",
  });
}

function removeRow(key: number) {
  rows.value = rows.value.filter(row => row.key !== key);
}

const valid = computed<boolean>(() => {
  const leads = rows.value.filter(row => row.role === "lead").length;
  return leads <= 1
    && rows.value.every(row => row.userId)
    && subjectRows.value.every(row => row.userId && row.courseIds.length > 0);
});

async function submit() {
  if (!(await confirmSave(classGroup.name))) return;
  const teachers: ClassTeacher[] = rows.value
    .filter((row): row is TeacherRow & { userId: string } => Boolean(row.userId))
    .map(row => ({ user_id: row.userId, role: row.role }));

  const result = await run(() => $fetch<{ data: ClassGroup }>(`/api/academics/classes/${classGroup.id}/teachers`, {
    method: "PUT",
    body: {
      teachers,
      subject_teachers: subjectRows.value.flatMap(row =>
        row.courseIds.map(courseId => ({ user_id: row.userId, course_id: courseId }))),
    },
  }));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('academics.classes.teachers.title', { name: classGroup.name })"
    :description="t('academics.classes.teachers.description')"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <UAlert
        v-if="teachers.length === 0 && rows.length + subjectRows.length === 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :title="t('academics.classes.teachers.noTeachers')"
        :actions="[{ label: t('academics.classes.teachers.goToTeachers'), to: localePath('/academics/teachers'), color: 'neutral', variant: 'outline' }]"
      />

      <UForm
        v-else
        :state="{ rows, subjectRows }"
        class="space-y-4"
        @submit="submit"
      >
        <p class="text-sm text-muted">
          {{ t(`academics.classes.teachers.hint.${classGroup.teaching_mode}`) }}
        </p>

        <ul
          v-auto-animate
          class="space-y-2"
        >
          <li
            v-for="row in rows"
            :key="row.key"
            class="grid items-center gap-2 border-b border-default pb-3 sm:grid-cols-[1fr_10rem_auto] sm:border-0 sm:pb-0"
          >
            <USelectMenu
              v-model="row.userId"
              :items="staffItems(row, rows)"
              :avatar="chosenAvatar(staffItems(row, rows), row.userId)"
              value-key="value"
              :placeholder="t('academics.classes.teachers.person')"
              :aria-label="t('academics.classes.teachers.person')"
              class="w-full"
            />

            <USelectMenu
              v-model="row.role"
              :items="roleItems"
              value-key="value"
              :aria-label="t('academics.classes.teachers.role')"
              class="w-full"
            />

            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              :aria-label="t('common.delete')"
              class="justify-self-end"
              @click="removeRow(row.key)"
            />
          </li>

          <li v-if="rows.length === 0">
            <AppEmpty
              size="xs"
              icon="i-lucide-user-round-plus"
              :title="t('academics.classes.teachers.empty')"
              class="rounded-lg border border-dashed border-default py-5"
            />
          </li>
        </ul>

        <UButton
          :label="t('academics.classes.teachers.add')"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="rows.length >= 10"
          @click="addRow"
        />

        <div class="space-y-3 pt-4 border-default border-t">
          <div>
            <p class="font-medium text-highlighted text-sm">
              {{ t("academics.classes.teachers.subjects.title") }}
            </p>

            <p class="text-muted text-sm">
              {{ t("academics.classes.teachers.subjects.description") }}
            </p>
          </div>

          <ul
            v-auto-animate
            class="space-y-2"
          >
            <li
              v-for="row in subjectRows"
              :key="row.key"
              class="grid items-center gap-2 border-b border-default pb-3 sm:grid-cols-[1fr_1fr_auto] sm:border-0 sm:pb-0"
            >
              <USelectMenu
                :model-value="row.userId"
                :items="staffItems(row, subjectRows)"
                :avatar="chosenAvatar(staffItems(row, subjectRows), row.userId)"
                value-key="value"
                :placeholder="t('academics.classes.teachers.person')"
                :aria-label="t('academics.classes.teachers.person')"
                class="w-full"
                @update:model-value="choosePerson(row, String($event))"
              />

              <USelectMenu
                v-model="row.courseIds"
                :items="courseItems"
                value-key="value"
                multiple
                :placeholder="t('academics.classes.teachers.subjects.choose')"
                :aria-label="t('academics.classes.teachers.subjects.choose')"
                class="w-full"
              />

              <UButton
                icon="i-lucide-trash-2"
                color="error"
                variant="ghost"
                :aria-label="t('common.delete')"
                @click="subjectRows = subjectRows.filter(item => item.key !== row.key)"
              />
            </li>
          </ul>

          <UButton
            :label="t('academics.classes.teachers.subjects.add')"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="courseItems.length === 0"
            @click="subjectRows.push({ key: nextKey++, userId: undefined, courseIds: [] })"
          />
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
            :disabled="!valid"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
