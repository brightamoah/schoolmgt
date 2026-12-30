<script lang="ts" setup>
import type { AcademicPeriod, AssessmentComponent, AssessmentSummary, ClassGroup, Course } from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { uuidv7 } from "@athena/domain-kit";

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
const { showResult } = useServerToast();
const savedOnDevice = useSavedOnDevice();
const { online, saveAssessment, queuedAssessment } = useOffline();
const saving = ref<boolean>(false);
/** The school does not have it yet, so its class and subject can still be corrected. */
const unsent = computed<boolean>(() => Boolean(assessment && queuedAssessment(assessment.id)));
/** Why it was not saved, shown in the form. */
const problem = ref<{ title: string; description: string } | null>(null);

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
  if (!value) return;
  Object.assign(state, defaults());
  // Its class may have been closed in the meantime: then another one has to be chosen.
  if (unsent.value && !classes.some(item => item.id === state.classId)) state.classId = undefined;
  problem.value = null;
  chooseCourse();
  chooseComponent();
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

/** Leaves out a subject the class does not offer this person, and picks the only one there is. */
function chooseCourse() {
  const list = classCourses.value;
  if ((!assessment || unsent.value) && state.courseId && !list.some(item => item.id === state.courseId)) state.courseId = undefined;
  if (!state.courseId && list.length === 1) state.courseId = list[0]!.id;
}
function chooseComponent() {
  if (!classComponents.value.some(item => item.id === state.componentId)) state.componentId = classComponents.value[0]?.id;
}
watch(classCourses, chooseCourse);
watch(classComponents, chooseComponent, { immediate: true });

const canSubmit = computed<boolean>(() =>
  Boolean(state.classId && state.courseId && state.componentId && state.title.trim() && state.maxScore > 0));

/** What the list and mark sheet show until the server has it. */
function draftAssessment(): AssessmentSummary | null {
  const classGroup = classes.find(item => item.id === state.classId);
  const course = courses.find(item => item.id === state.courseId);
  const component = components.find(item => item.id === state.componentId);
  if (!classGroup || !course || !component) return null;
  return {
    id: assessment?.id ?? uuidv7(),
    institution_id: institutionId,
    class_group_id: classGroup.id,
    class_name: classGroup.name,
    course_id: course.id,
    course_name: course.name,
    course_code: course.code,
    academic_period_id: period.id,
    period_name: period.name,
    component_id: component.id,
    component_name: component.name,
    component_kind: component.kind,
    component_weight: component.weight,
    title: state.title.trim(),
    max_score: state.maxScore,
    held_on: state.heldOn || null,
    status: "draft",
    marked: 0,
    roster: assessment?.roster ?? 0,
    average_percent: null,
    published_at: null,
    updated_at: new Date().toISOString(),
  };
}

function done(saved: AssessmentSummary) {
  emit("saved", saved);
  open.value = false;
}

/** Keeps it on this device until the server has answered. False when it has to be sent directly. */
async function saveOnDevice(draft: AssessmentSummary): Promise<boolean> {
  const outcome = await saveAssessment(draft);
  if (outcome === "sending") {
    problem.value = {
      title: t("assessment.form.sending.title"),
      description: t("assessment.form.sending.description"),
    };
    return true;
  }
  if (!outcome) {
    if (online.value) return false;
    problem.value = {
      title: t("assessment.form.notOnDevice.title"),
      description: t("assessment.form.notOnDevice.description"),
    };
    return true;
  }
  if (outcome.state === "sent") {
    const result = outcome.result as { data: AssessmentSummary } | null;
    showResult(result);
    done(result?.data ?? draft);
  }
  else if (outcome.state === "refused") {
    problem.value = outcome.change.problem;
  }
  else {
    savedOnDevice.show();
    done(draft);
  }
  return true;
}

async function submit() {
  if (!canSubmit.value || saving.value) return;
  if (assessment && !(await confirmSave(assessment.title))) return;
  problem.value = null;
  const draft = draftAssessment();
  // One the server already has is changed there, and one it does not have never is.
  if (unsent.value && !draft) return;
  if (draft && (!assessment || unsent.value)) {
    saving.value = true;
    try {
      if (await saveOnDevice(draft)) return;
    }
    finally {
      saving.value = false;
    }
  }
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
  if (result) done(result.data);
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
              :disabled="Boolean(assessment) && !unsent"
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
              :disabled="Boolean(assessment) && !unsent"
              :placeholder="t('assessment.form.pickCourse', { course: terms.course.toLowerCase() })"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          :label="t('assessment.form.title')"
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

        <div v-auto-animate>
          <UAlert
            v-if="problem"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem.title"
            :description="problem.description"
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
            :label="assessment ? t('common.save') : t('common.create')"
            :loading="pending || saving"
            :disabled="!canSubmit"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>
