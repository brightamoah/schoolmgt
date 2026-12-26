<script lang="ts" setup>
import type { AcademicPeriod, AssessmentComponent, AssessmentSummary, ClassGroup, Course } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";

const {
  institutionId,
  period,
  classes,
  courses,
  components,
  courseIdsFor = () => null,
  assessment = null,
  initialClassId,
  initialCourseId,
} = defineProps<{
  institutionId: string;
  period: AcademicPeriod;
  classes: ClassGroup[];
  courses: Course[];
  /** Every component of the school (school-wide and level overrides). */
  components: AssessmentComponent[];
  /** The subjects the user may add work for in a class; null means all of them. */
  courseIdsFor?: (classGroup: ClassGroup) => string[] | null;
  assessment?: AssessmentSummary | null;
  initialClassId?: string;
  initialCourseId?: string;
}>();

const emit = defineEmits<{
  saved: [assessment: AssessmentSummary];
}>();

const open = defineModel<boolean>("open", { default: false });

type State = {
  classId: string | undefined;
  courseId: string | undefined;
  componentId: string | undefined;
  title: string;
  maxScore: number;
  heldOn: string;
};

const { t } = useI18n();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { run, pending } = useApiAction();

function defaults(): State {
  return {
    classId: assessment?.class_group_id ?? initialClassId ?? classes[0]?.id,
    courseId: assessment?.course_id ?? initialCourseId,
    componentId: assessment?.component_id,
    title: assessment?.title ?? "",
    maxScore: assessment?.max_score ?? 100,
    heldOn: assessment?.held_on ?? "",
  };
}

const state = reactive<State>(defaults());

watch(open, (value) => {
  if (value) Object.assign(state, defaults());
});

const classItems = computed<SelectMenuItem[]>(() => classes.map(item => ({ label: item.name, value: item.id })));
const classCourses = computed<Course[]>(() => {
  const classGroup = classes.find(item => item.id === state.classId);
  const allowed = classGroup
    ? courseIdsFor(classGroup)
    : null;
  return allowed
    ? courses.filter(item => allowed.includes(item.id))
    : courses;
});
const courseItems = computed<SelectMenuItem[]>(() =>
  classCourses.value.map(item => ({ label: `${item.name} (${item.code})`, value: item.id })));

watch(classCourses, (list) => {
  if (!assessment && state.courseId && !list.some(item => item.id === state.courseId)) state.courseId = undefined;
  if (!state.courseId && list.length === 1) state.courseId = list[0]!.id;
});

/** A level with its own components uses those; every other class uses the school's. */
const classComponents = computed<AssessmentComponent[]>(() => {
  const levelId = classes.find(item => item.id === state.classId)?.level_id ?? null;
  const own = levelId
    ? components.filter(item => item.level_id === levelId)
    : [];
  return (own.length > 0
    ? own
    : components.filter(item => item.level_id === null)).sort((a, b) => a.sequence - b.sequence);
});

const componentItems = computed<SelectMenuItem[]>(() =>
  classComponents.value.map(item => ({
    label: t("assessment.form.componentOption", { name: item.name, weight: item.weight }),
    value: item.id,
  })));

watch(classComponents, (list) => {
  if (!list.some(item => item.id === state.componentId)) state.componentId = list[0]?.id;
}, { immediate: true });

const canSubmit = computed<boolean>(() =>
  Boolean(state.classId && state.courseId && state.componentId && state.title.trim() && state.maxScore > 0));

async function submit() {
  if (!canSubmit.value) return;
  if (assessment && !(await confirmSave(assessment.title))) return;
  const fields = {
    institution_id: institutionId,
    component_id: state.componentId,
    title: state.title,
    max_score: state.maxScore,
    held_on: state.heldOn || null,
  };
  const result = await run(() => (assessment
    ? $fetch<{ data: AssessmentSummary }>(`/api/assessment/assessments/${assessment.id}`, { method: "PUT", body: fields })
    : $fetch<{ data: AssessmentSummary }>("/api/assessment/assessments", {
        method: "POST",
        body: {
          ...fields,
          class_group_id: state.classId,
          course_id: state.courseId,
          academic_period_id: period.id,
        },
      })));
  if (result) {
    emit("saved", result.data);
    open.value = false;
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="assessment ? t('assessment.form.editTitle') : t('assessment.form.createTitle')"
    :description="t('assessment.form.description', { term: period.name })"
  >
    <template #body>
      <UForm
        :state="state"
        class="space-y-5"
        @submit="submit"
      >
        <UAlert
          v-if="classComponents.length === 0"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="t('assessment.form.noComponents')"
        />

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="terms.class"
            name="classId"
            required
          >
            <USelectMenu
              v-model="state.classId"
              :placeholder="t('placeholders.choose')"
              :items="classItems"
              value-key="value"
              :disabled="Boolean(assessment)"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="terms.course"
            name="courseId"
            required
          >
            <USelectMenu
              v-model="state.courseId"
              :items="courseItems"
              value-key="value"
              :disabled="Boolean(assessment)"
              :placeholder="t('assessment.form.pickCourse', { course: terms.course.toLowerCase() })"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('assessment.form.title')"
          :description="t('assessment.form.titleHint')"
          name="title"
          required
        >
          <UInput
            v-model="state.title"
            :placeholder="t('placeholders.assessmentTitle')"
            :maxlength="120"
            required
            class="w-full"
          />
        </UFormField>

        <UFormField
          :label="t('assessment.form.component')"
          :description="t('assessment.form.componentHint')"
          name="componentId"
          required
        >
          <USelectMenu
            v-model="state.componentId"
            :placeholder="t('placeholders.choose')"
            :items="componentItems"
            value-key="value"
            class="w-full"
          />
        </UFormField>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :label="t('assessment.form.maxScore')"
            name="maxScore"
            required
          >
            <UInputNumber
              v-model="state.maxScore"
              :placeholder="t('placeholders.maxScore')"
              :min="1"
              :max="1000"
              :step="1"
              class="w-full"
            />
          </UFormField>

          <UFormField
            :label="t('assessment.form.heldOn')"
            name="heldOn"
          >
            <FormDatePicker
              v-model="state.heldOn"
              :min="period.starts_on"
              :max="period.ends_on"
              clearable
              :aria-label="t('assessment.form.heldOn')"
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
            :label="assessment ? t('common.save') : t('common.create')"
            :loading="pending"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
