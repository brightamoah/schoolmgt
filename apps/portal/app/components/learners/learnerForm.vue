<script lang="ts" setup>
import type {
  AcademicYear,
  ClassGroup,
  EducationLevel,
  House,
  Institution,
  Learner,
  LearnerResponse,
  LearnerSex,
  Residency,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import type { LearnerFields } from "~/lib/device/learnerChange";
import type { ChangeOutcome } from "~/lib/device/queue";
import type { GuardianDraft } from "~/utils/guardianDraft";
import { learnerSexSchema, residencySchema } from "@athena/contracts";
import { uuidv7 } from "@athena/domain-kit";
import { learnerFields } from "~/lib/device/learnerChange";

const {
  institution,
  learner = null,
  years,
  levels,
  classes,
  houses,
} = defineProps<{
  institution: Institution;
  /** The learner to edit; `null` admits a new one. */
  learner?: Learner | null;
  years: AcademicYear[];
  levels: EducationLevel[];
  classes: ClassGroup[];
  houses: House[];
}>();

const emit = defineEmits<{
  saved: [learner: Learner];
}>();

const open = defineModel<boolean>("open", { default: false });

/** Reka UI selects cannot hold an empty value, so "none" stands for null. */
const NONE = "none";

interface LearnerState {
  admissionNumber: string;
  firstName: string;
  middleName: string;
  lastName: string;
  preferredName: string;
  dateOfBirth: string;
  sex: LearnerSex | typeof NONE;
  admissionDate: string;
  nationality: string;
  nationalId: string;
  religion: string;
  homeLanguage: string;
  residency: Residency;
  houseId: string;
  previousSchool: string;
  examIndexNumber: string;
  medicalNotes: string;
  specialNeeds: string;
  classGroupId: string;
  overrideCapacity: boolean;
}

const { t, locale } = useI18n();
const optionWords = useOptionWords();
const confirmSave = useConfirmSave();
const terms = useAcademicTerms();
const { can } = usePermissions();
const { showResult, showError } = useServerToast();
const { user } = useUserSession();
const savedOnDevice = useSavedOnDevice();
const { online, saveAdmission, queuedAdmission, saveLearner, queuedLearner, saveRequest, discard } = useOffline();

/** Admitted on this device and not at the school yet, so everything can still be corrected. */
const admission = computed(() => (learner && queuedAdmission(learner.id)) || null);
const admitting = computed<boolean>(() => !learner || Boolean(admission.value));
/** Made once for each new learner, so trying again never admits them twice. */
const ids = ref<{ learner: string; change: string; madeAt: string }>({ learner: "", change: "", madeAt: "" });

const pending = ref<boolean>(false);
const errorMessage = ref<string>("");
const photo = ref<Blob | null>(null);
const guardians = ref<GuardianDraft[]>([]);

/** Health notes are never kept on a device, so they can only be written while there is a connection. */
const canSeeHealth = computed<boolean>(() =>
  can("learners.manage") && online.value && (!learner || Boolean(learner.health)));
const boardingOffered = computed<boolean>(() =>
  institution.boarding === "boarding" || institution.boarding === "day_and_boarding");

function defaults(): LearnerState {
  return {
    admissionNumber: learner?.admission_number ?? "",
    firstName: learner?.first_name ?? "",
    middleName: learner?.middle_name ?? "",
    lastName: learner?.last_name ?? "",
    preferredName: learner?.preferred_name ?? "",
    dateOfBirth: learner?.date_of_birth ?? "",
    sex: learner?.sex ?? NONE,
    admissionDate: learner?.admission_date ?? todayIsoDate(),
    nationality: learner?.nationality ?? institution.country_code ?? "",
    nationalId: learner?.national_id ?? "",
    religion: learner?.religion ?? "",
    homeLanguage: learner?.home_language ?? "",
    residency: learner?.residency ?? (institution.boarding === "boarding"
      ? "boarding"
      : "day"),
    houseId: learner?.house_id ?? NONE,
    previousSchool: learner?.previous_school ?? "",
    examIndexNumber: learner?.exam_index_number ?? "",
    medicalNotes: learner?.health?.medical_notes ?? "",
    specialNeeds: learner?.health?.special_needs ?? "",
    classGroupId: admission.value?.payload.body.enrolment?.class_group_id ?? NONE,
    overrideCapacity: admission.value?.payload.body.enrolment?.override_capacity ?? false,
  };
}

const state = reactive<LearnerState>(defaults());

watch(open, (value) => {
  if (!value) return;
  Object.assign(state, defaults());
  photo.value = null;
  guardians.value = learner
    ? structuredClone(toRaw(admission.value?.payload.guardians) ?? [])
    : [
        newGuardianDraft(true),
      ];
  errorMessage.value = "";
  ids.value = {
    learner: uuidv7(),
    change: uuidv7(),
    madeAt: new Date().toISOString(),
  };
}, { immediate: true });

const sexItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("learners.form.notRecorded"),
    value: NONE,
  },
  ...learnerSexSchema.options.map(value => ({
    label: t(`learners.sex.${value}`),
    value,
  })),
]);

const residencyItems = computed<SelectMenuItem[]>(() =>
  residencySchema.options.map(value => ({
    label: t(`learners.residency.${value}`),
    value,
  })),
);

const houseItems = computed<SelectMenuItem[]>(() => [
  {
    label: t("common.none"),
    value: NONE,
  },
  ...houses
    .filter(house => house.is_active || house.id === learner?.house_id)
    .map(house => ({ label: house.name, value: house.id })),
]);

/** Classes of open years, newest year first: "Basic 4 Gold · 2026/27". */
const classItems = computed<SelectMenuItem[]>(() => {
  const openYears = years.filter(year => year.status !== "closed");
  const yearNames = new Map(openYears.map(year => [year.id, year.name]));
  return [
    {
      label: t("learners.form.placeLater"),
      value: NONE,
    },
    ...classes
      .filter(item => item.status === "active" && yearNames.has(item.academic_year_id))
      .map(item => ({ label: `${item.name} · ${yearNames.get(item.academic_year_id)}`, value: item.id })),
  ];
});

const selectedClass = computed<ClassGroup | undefined>(() => classes.find(item => item.id === state.classGroupId));

/** The external exam of the level the learner is (or will be) in, such as BECE or WASSCE. */
const externalExam = computed<string | null>(() => {
  const levelId = selectedClass.value?.level_id ?? learner?.current_enrolment?.education_level_id;
  return levels.find(level => level.id === levelId)?.external_exam ?? null;
});

const showExamIndex = computed<boolean>(() =>
  Boolean(externalExam.value || state.examIndexNumber));
const showHouses = computed<boolean>(() => houses.length > 0 || boardingOffered.value);

const admissionExample = computed<string>(() =>
  `${institution.code}/${(state.admissionDate || todayIsoDate()).slice(0, 4)}/0001`);

function orNull(value: string): string | null {
  return value === NONE
    ? null
    : value;
}

function addGuardian() {
  guardians.value.push(newGuardianDraft(guardians.value.length === 0));
}

function removeGuardian(key: string) {
  guardians.value = guardians.value.filter(item => item.key !== key);
}

/** Only one primary contact: ticking one clears the others. */
watch(
  () => guardians.value.map(item => item.isPrimary),
  (now, before) => {
    const changed = now.findIndex((value, index) => value && !before?.[index]);
    if (changed === -1) return;
    guardians.value.forEach((item, index) => {
      if (index !== changed) item.isPrimary = false;
    });
  },
);

function healthChanged(): boolean {
  return canSeeHealth.value
    && (state.medicalNotes.trim() !== (learner?.health?.medical_notes ?? "")
      || state.specialNeeds.trim() !== (learner?.health?.special_needs ?? ""));
}

function body() {
  return {
    first_name: state.firstName,
    middle_name: state.middleName,
    last_name: state.lastName,
    preferred_name: state.preferredName,
    date_of_birth: state.dateOfBirth || null,
    sex: state.sex === NONE
      ? null
      : state.sex,
    admission_date: state.admissionDate,
    nationality: state.nationality,
    national_id: state.nationalId,
    religion: state.religion,
    home_language: state.homeLanguage,
    residency: state.residency,
    house_id: orNull(state.houseId),
    previous_school: state.previousSchool,
    exam_index_number: state.examIndexNumber,
  };
}

const health = () => ({ medical_notes: state.medicalNotes, special_needs: state.specialNeeds });

function admissionBody() {
  return {
    ...body(),
    institution_id: institution.id,
    admission_number: state.admissionNumber.trim().toUpperCase(),
    guardians: guardians.value.map(draft => draftToLink(draft, institution.country_code)),
    enrolment: state.classGroupId === NONE
      ? null
      : { class_group_id: state.classGroupId, override_capacity: state.overrideCapacity },
  };
}

/** The new learner as pages show them until the school has them. */
function draftLearner(): Learner {
  const id = admission.value?.target ?? ids.value.learner;
  const placed = selectedClass.value;
  const level = levels.find(item => item.id === placed?.level_id);
  const enrolment = placed && {
    id: ids.value.change,
    academic_year_id: placed.academic_year_id,
    class_group_id: placed.id,
    class_name: placed.name,
    education_level_id: placed.level_id,
    level_name: level?.name ?? null,
  };
  return {
    ...learnerFields({
      ...body(),
      admission_number: state.admissionNumber.trim().toUpperCase(),
    } as LearnerFields),
    id,
    institution_id: institution.id,
    status: "active",
    status_reason: null,
    left_on: null,
    photo_version: null,
    has_portal_access: false,
    version: 1,
    created_at: ids.value.madeAt,
    current_enrolment: enrolment ?? null,
    guardians: guardians.value.map(draftAsLink),
    enrolments: enrolment
      ? [
          {
            ...enrolment,
            learner_id: id,
            academic_year_name: years.find(year => year.id === enrolment.academic_year_id)?.name ?? "",
            programme_id: null,
            programme_name: null,
            status: "active",
            enrolled_on: state.admissionDate,
            left_on: null,
            reason: null,
          },
        ]
      : [],
  };
}

/** The learner exists by now, so a failed photo only costs the photo: say so and carry on. */
async function uploadPhoto(created: Learner): Promise<Learner> {
  if (!photo.value) return created;
  try {
    const result = await $fetch<{ data: { photo_version: string | null } }>(`/api/learners/${created.id}/photo`, {
      method: "PUT",
      body: photo.value,
      headers: { "content-type": photo.value.type },
    });
    return { ...created, photo_version: result.data.photo_version };
  }
  catch (error) {
    showError(error);
    return created;
  }
}

async function finish(saved: Learner, answer: unknown = null) {
  const shown = learner
    ? saved
    : await uploadPhoto(saved);
  if (answer) showResult(answer);
  emit("saved", shown);
  open.value = false;
}

/** Goes on with what became of a change. False when this device keeps nothing, so it has to be sent directly. */
async function settle(outcome: ChangeOutcome | "sending" | null, draft: Learner): Promise<boolean> {
  if (!outcome) return false;
  if (outcome === "sending") {
    errorMessage.value = t("learners.form.sending");
    return true;
  }
  if (outcome.state === "refused") {
    errorMessage.value = outcome.change.problem?.description ?? t("learners.saveError");
    return true;
  }
  if (outcome.state === "sent") {
    const answer = outcome.result as LearnerResponse | null;
    await finish(answer?.data ?? draft, answer);
    return true;
  }
  // Somebody else changed the same details: the learner's page asks which are right.
  if (outcome.state === "waiting") savedOnDevice.show();
  // Sent after the learner, who has to be there first.
  if (photo.value) {
    await saveRequest(`photo:${draft.id}`, await photoRequest({
      learnerId: draft.id,
      institutionId: institution.id,
      name: learnerFullName(draft),
    }, photo.value));
  }
  emit("saved", draft);
  open.value = false;
  return true;
}

async function admit() {
  const draft = draftLearner();
  if (!healthChanged()) {
    const kept = await saveAdmission({
      learner: draft,
      body: admissionBody(),
      guardians: guardians.value,
    });
    if (await settle(kept, draft)) return;
  }
  const answer = await $fetch<LearnerResponse>("/api/learners", {
    method: "POST",
    body: {
      ...admissionBody(),
      ...health(),
      id: draft.id,
      change: { id: ids.value.change, made_by: user.value!.id, made_at: ids.value.madeAt },
    },
  });
  if (admission.value) await discard(admission.value.id);
  await finish(answer.data, answer);
}

async function change(current: Learner) {
  const fields = learnerFields({
    ...body(),
    admission_number: state.admissionNumber.trim().toUpperCase(),
  } as LearnerFields);
  const earlier = queuedLearner(current.id);
  const { version, base } = earlier?.payload ?? {
    version: current.version,
    base: learnerFields(current),
  };
  if (!healthChanged()) {
    const kept = await saveLearner({
      learner_id: current.id,
      institution_id: institution.id,
      name: learnerFullName({
        ...current,
        ...fields,
      }),
      version,
      base,
      fields,
    });
    if (await settle(kept, {
      ...current,
      ...fields,
    })) {
      return;
    }
  }
  const answer = await $fetch<LearnerResponse>(`/api/learners/${current.id}`, {
    method: "PUT",
    body: {
      ...fields,
      ...(canSeeHealth.value && health()),
      version,
    },
  });
  // This answer has what still waited on the device.
  if (earlier) await discard(earlier.id);
  await finish(answer.data, answer);
}

async function submit() {
  if (learner && !(await confirmSave(`${learner.first_name} ${learner.last_name}`))) return;
  pending.value = true;
  errorMessage.value = "";
  try {
    if (learner && !admission.value) await change(learner);
    else await admit();
  }
  catch (error) {
    errorMessage.value = (error as { status?: number }).status || !healthChanged()
      ? messageFromError(error, t("learners.saveError"))
      : t("learners.form.healthNeedsInternet");
  }
  finally {
    pending.value = false;
  }
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="learner ? t('learners.edit') : t('learners.add')"
    :description="learner ? learnerFullName(learner) : t('learners.form.description')"
    :ui="{ content: 'sm:max-w-3xl', body: 'p-0 sm:p-0' }"
  >
    <template #body>
      <UForm
        id="learner-form"
        :state="state"
        class="divide-y divide-default"
        @submit="submit"
      >
        <section class="space-y-4 p-4 sm:p-6">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("learners.form.sections.personal") }}
          </h3>

          <LearnersPhotoField
            v-if="!learner && online"
            v-model="photo"
            :name="`${state.firstName} ${state.lastName}`"
          />

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :label="t('learners.form.firstName')"
              required
            >
              <UInput
                v-model="state.firstName"
                :placeholder="t('placeholders.firstName')"
                :maxlength="80"
                autocomplete="off"
                required
                class="w-full"
              />
            </UFormField>

            <UFormField
              :label="t('learners.form.lastName')"
              required
            >
              <UInput
                v-model="state.lastName"
                :placeholder="t('placeholders.lastName')"
                :maxlength="80"
                autocomplete="off"
                required
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.middleName')">
              <UInput
                v-model="state.middleName"
                :placeholder="t('placeholders.middleName')"
                :maxlength="120"
                autocomplete="off"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.preferredName')">
              <UInput
                v-model="state.preferredName"
                :placeholder="t('placeholders.preferredName')"
                :maxlength="80"
                autocomplete="off"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.dateOfBirth')">
              <FormDatePicker
                v-model="state.dateOfBirth"
                :max="state.admissionDate || undefined"
                clearable
              />
            </UFormField>

            <UFormField :label="t('learners.form.sex')">
              <USelectMenu
                v-model="state.sex"
                :placeholder="t('placeholders.choose')"
                :items="sexItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.nationality')">
              <FormCountrySelect v-model="state.nationality" />
            </UFormField>

            <UFormField
              :label="t('learners.form.nationalId')"
              :help="t('learners.form.nationalIdHelp')"
            >
              <UInput
                v-model="state.nationalId"
                :placeholder="t('placeholders.nationalId')"
                :maxlength="40"
                autocomplete="off"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.homeLanguage')">
              <FormSuggestInput
                v-model="state.homeLanguage"
                :suggestions="languageSuggestions(locale)"
                :placeholder="t('learners.form.homeLanguageHint')"
                :maxlength="60"
              />
            </UFormField>

            <UFormField :label="t('learners.form.religion')">
              <FormSuggestInput
                v-model="state.religion"
                :suggestions="optionWords('religions')"
                :placeholder="t('placeholders.religion')"
                :maxlength="60"
              />
            </UFormField>
          </div>
        </section>

        <section class="space-y-4 p-4 sm:p-6">
          <h3 class="text-base font-semibold text-highlighted">
            {{ t("learners.form.sections.school") }}
          </h3>

          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :label="t('learners.form.admissionNumber')"
              :required="!admitting"
              :help="!admitting ? undefined : t('learners.form.admissionNumberHelp', { example: admissionExample })"
            >
              <UInput
                v-model="state.admissionNumber"
                :placeholder="t('placeholders.admissionNumber')"
                :maxlength="40"
                :required="!admitting"
                autocomplete="off"
                class="w-full uppercase"
              />
            </UFormField>

            <UFormField
              :label="t('learners.form.admissionDate')"
              required
            >
              <FormDatePicker
                v-model="state.admissionDate"
                required
              />
            </UFormField>

            <UFormField
              v-if="admitting"
              :label="terms.class"
              class="sm:col-span-2"
            >
              <USelectMenu
                v-model="state.classGroupId"
                :placeholder="t('placeholders.choose')"
                :items="classItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UCheckbox
              v-if="admitting && selectedClass?.capacity"
              v-model="state.overrideCapacity"
              :label="t('learners.form.overrideCapacity')"
              class="sm:col-span-2"
            />

            <UFormField
              v-if="boardingOffered"
              :label="t('learners.form.residency')"
              required
            >
              <USelectMenu
                v-model="state.residency"
                :items="residencyItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="showHouses"
              :label="t('learners.form.house')"
            >
              <USelectMenu
                v-model="state.houseId"
                :placeholder="t('placeholders.choose')"
                :items="houseItems"
                value-key="value"
                class="w-full"
              />
            </UFormField>

            <UFormField
              v-if="showExamIndex"
              :label="externalExam ? t('learners.form.examIndex', { exam: externalExam }) : t('learners.form.examIndexGeneric')"
            >
              <UInput
                v-model="state.examIndexNumber"
                :placeholder="t('placeholders.examIndex')"
                :maxlength="40"
                autocomplete="off"
                class="w-full"
              />
            </UFormField>

            <UFormField :label="t('learners.form.previousSchool')">
              <UInput
                v-model="state.previousSchool"
                :placeholder="t('placeholders.previousSchool')"
                :maxlength="160"
                class="w-full"
              />
            </UFormField>
          </div>
        </section>

        <section
          v-if="admitting"
          class="space-y-4 p-4 sm:p-6"
        >
          <div class="flex items-start justify-between gap-4">
            <div>
              <h3 class="text-base font-semibold text-highlighted">
                {{ t("learners.form.sections.guardians") }}
              </h3>

              <p class="text-sm text-muted">
                {{ t("learners.form.guardiansHelp") }}
              </p>
            </div>

            <UButton
              v-if="guardians.length < 6"
              :label="t('learners.guardian.add')"
              icon="i-lucide-plus"
              color="neutral"
              variant="outline"
              size="sm"
              @click="addGuardian"
            />
          </div>

          <div
            v-auto-animate
            class="space-y-6"
          >
            <div
              v-for="(draft, index) in guardians"
              :key="draft.key"
              class="space-y-4 border-t border-default pt-4 first:border-t-0 first:pt-0"
            >
              <div class="flex items-center justify-between gap-3">
                <p class="text-xs font-medium text-muted">
                  {{ t("learners.guardian.number", { number: index + 1 }) }}
                </p>

                <UButton
                  :label="t('learners.guardian.remove')"
                  color="error"
                  variant="link"
                  size="sm"
                  @click="removeGuardian(draft.key)"
                />
              </div>

              <LearnersGuardianFields
                v-model="guardians[index]!"
                :country="institution.country_code"
              />
            </div>
          </div>
        </section>

        <section
          v-if="canSeeHealth"
          class="space-y-4 p-4 sm:p-6"
        >
          <div>
            <h3 class="text-base font-semibold text-highlighted">
              {{ t("learners.form.sections.health") }}
            </h3>

            <p class="text-sm text-muted">
              {{ t("learners.form.healthHelp") }}
            </p>
          </div>

          <UFormField :label="t('learners.form.medicalNotes')">
            <UTextarea
              v-model="state.medicalNotes"
              :maxlength="2000"
              :rows="3"
              autoresize
              :placeholder="t('learners.form.medicalNotesHint')"
              class="w-full"
            />
          </UFormField>

          <UFormField :label="t('learners.form.specialNeeds')">
            <UTextarea
              v-model="state.specialNeeds"
              :placeholder="t('placeholders.support')"
              :maxlength="2000"
              :rows="3"
              autoresize
              class="w-full"
            />
          </UFormField>
        </section>

        <p
          v-else-if="!online"
          class="p-4 text-sm text-muted sm:p-6"
        >
          {{ t(learner ? "learners.form.offlineEdit" : "learners.form.offlineNew") }}
        </p>
      </UForm>
    </template>

    <template #footer>
      <div
        v-auto-animate
        class="w-full space-y-3"
      >
        <UAlert
          v-if="errorMessage"
          key="error"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />

        <div
          key="actions"
          class="flex justify-end gap-2"
        >
          <UButton
            :label="t('common.cancel')"
            color="neutral"
            variant="ghost"
            @click="open = false"
          />

          <UButton
            type="submit"
            form="learner-form"
            :label="learner ? t('common.save') : t('learners.add')"
            :loading="pending"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
