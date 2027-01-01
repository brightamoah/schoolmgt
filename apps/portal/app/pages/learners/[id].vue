<script lang="ts" setup>
import type {
  AcademicYear,
  AcademicYearListResponse,
  ClassGroup,
  EducationLevel,
  FamilySubjectType,
  House,
  HouseListResponse,
  IdCardPage,
  Institution,
  Learner,
  LearnerGuardian,
  LearnerResponse,
} from "@athena/contracts";
import type { DropdownMenuItem, TableColumn, TabsItem } from "@nuxt/ui";
import type { EnrolmentAction } from "~/components/learners/enrolmentForm.vue";

type AccessSubject = { type: FamilySubjectType; id: string; name: string; email: string | null };

definePageMeta({
  pageHeading: false,
  layout: "dashboard",
  middleware: ["auth", "permission"],
  permission: "learners.view",
  pageTitle: "learners.profile.title",
  pageWidth: "xl",
});

const { t, locale } = useI18n();
const route = useRoute();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { institutions } = useCurrentInstitution();
const { can } = usePermissions();
const confirm = useConfirm();
const { run } = useApiAction();
const { online, queuedAdmission, queuedLearner, guardianEdits, requestsOf, withUnsent } = useOffline();
const saveRequest = useSaveRequest();

const canManage = computed<boolean>(() => can("learners.manage"));
const { uses } = useModules();
const canSeeAssessment = computed<boolean>(() =>
  uses("assessment") && (can("assessment.enter") || can("assessment.view") || can("assessment.manage")));
const learnerId = computed<string>(() => String(route.params.id));

const editOpen = ref<boolean>(false);
const statusOpen = ref<boolean>(false);
const guardianOpen = ref<boolean>(false);
const accessOpen = ref<boolean>(false);
const accessFor = ref<AccessSubject | null>(null);
const enrolmentOpen = ref<boolean>(false);
const editingLink = ref<LearnerGuardian | null>(null);
const enrolmentAction = ref<EnrolmentAction>("enrol");
const tab = ref<string>(typeof route.query.tab === "string"
  ? route.query.tab
  : "overview");

const { data, status, error, refresh } = useCachedFetch<LearnerResponse>(() => `/api/learners/${learnerId.value}`, {
  key: () => `learner-${learnerId.value}`,
});

/** As this person last saved them, also when the school does not have that yet. */
const learner = computed<Learner | null>(() => data.value
  ? withUnsent(data.value.data)
  : null);
const admission = computed(() => queuedAdmission(learnerId.value));
const edit = computed(() => queuedLearner(learnerId.value));
const choosing = ref<boolean>(false);
/** Class, status, photo and guardians that the school does not have yet. */
const requested = computed(() => requestsOf([
  "learner_class",
  "learner_status",
  "learner_photo",
  "guardian_add",
  "guardian_remove",
], learnerId.value));
const guardianChanges = computed(() => guardianEdits(learnerId.value));
const guardianConflict = computed(() => guardianChanges.value.find(change => change.state === "conflict") ?? null);
const choosingGuardian = ref<boolean>(false);
const unsentIds = computed<string>(() => [
  admission.value,
  edit.value,
  ...requested.value,
  ...guardianChanges.value,
].map(change => change?.id ?? "").join());
// Something arrived at the school, was corrected, or was discarded.
watch(unsentIds, () => void refresh());

const waitingItems = computed(() => [
  ...requested.value.map(({ id, state, payload, problem }) => ({
    id,
    state,
    title: t(`offline.requests.${payload.action}`),
    description: problem?.description ?? payload.detail ?? payload.name,
    to: localePath("/settings/offline"),
  })),
  ...guardianChanges.value.map(({ id, state, payload, problem }) => ({
    id,
    state,
    title: t("offline.changes.guardian"),
    description: problem?.description ?? payload.name,
    to: localePath("/settings/offline"),
  })),
]);
/** The next class or status depends on what became of the one before. */
const placing = computed<boolean>(() => requested.value.some(({ state, payload }) =>
  state === "waiting" && (payload.action === "learner_class" || payload.action === "learner_status")));
function beingRemoved(guardianId: string) {
  return requested.value.some(({ target }) => target === `guardian:${learnerId.value}:${guardianId}`);
}
const loading = computed<boolean>(() => status.value === "pending" && !data.value);
const institutionId = computed<string | undefined>(() => learner.value?.institution_id);
const institution = computed<Institution | null>(() =>
  institutions.value.find(item => item.id === institutionId.value) ?? null);

const { data: yearData } = useCachedFetch<AcademicYearListResponse>("/api/academics/years", {
  key: () => `academic-years-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: false,
});
const { data: levelData } = useCachedFetch<{ data: EducationLevel[] }>("/api/academics/levels", {
  key: () => `academic-levels-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: false,
});
const { data: classData } = useCachedFetch<{ data: ClassGroup[] }>("/api/academics/classes", {
  key: () => `academic-classes-${institutionId.value}-all`,
  query: { institution_id: institutionId },
  immediate: false,
});
const { data: houseData } = useCachedFetch<HouseListResponse>("/api/learners/houses", {
  key: () => `learner-houses-${institutionId.value}`,
  query: { institution_id: institutionId },
  immediate: false,
});

const years = computed<AcademicYear[]>(() => yearData.value?.data ?? []);
const levels = computed<EducationLevel[]>(() => levelData.value?.data ?? []);
const classes = computed<ClassGroup[]>(() => classData.value?.data ?? []);
const houses = computed<House[]>(() => houseData.value?.data ?? []);

const houseName = computed<string | null>(() =>
  houses.value.find(house => house.id === learner.value?.house_id)?.name ?? null);

const externalExam = computed<string | null>(() =>
  levels.value.find(level => level.id === learner.value?.current_enrolment?.education_level_id)?.external_exam ?? null);

const { isMobile } = useScreen();
const allTabs = computed<TabsItem[]>(() => [
  {
    label: t("learners.profile.tabs.overview"),
    icon: "i-lucide-layout-list",
    value: "overview",
    slot: "overview" as const,
  },
  {
    label: t("learners.profile.tabs.guardians"),
    icon: "i-lucide-users",
    value: "guardians",
    slot: "guardians" as const,
    badge: learner.value?.guardians.length || undefined,
  },
  {
    label: t("learners.profile.tabs.enrolments"),
    icon: "i-lucide-history",
    value: "enrolments",
    slot: "enrolments" as const,
  },
  ...(uses("attendance")
    ? [
        {
          label: t("learners.profile.tabs.attendance"),
          icon: "i-lucide-calendar-check",
          value: "attendance",
          slot: "attendance" as const,
        },
      ]
    : []),
  ...(canSeeAssessment.value
    ? [
        {
          label: t("learners.profile.tabs.assessment"),
          icon: "i-lucide-clipboard-list",
          value: "assessment",
          slot: "assessment" as const,
        },
      ]
    : []),
  {
    label: t("learners.idCard.tab"),
    icon: "i-lucide-id-card",
    value: "id-card",
    slot: "id-card" as const,
  },
  ...(can("finance.view") && uses("fees")
    ? [
        {
          label: t("nav.fees"),
          icon: "i-lucide-wallet",
          value: "fees",
          slot: "fees" as const,
        },
      ]
    : []),
]);
/** The school knows nothing about somebody who is only on this device. */
const tabs = computed<TabsItem[]>(() => (admission.value
  ? allTabs.value.filter(item => item.value === "overview" || item.value === "guardians")
  : allTabs.value));
const sections = computed(() => tabs.value.map(item => ({
  label: item.label ?? "",
  value: String(item.value ?? ""),
  ...(item.icon
    ? { icon: item.icon }
    : {}),
})));

const cardOptions = useIdCardOptions();
const { data: cardData, status: cardStatus, error: cardError, execute: loadCard } = useCachedFetch<{ data: IdCardPage }>("/api/learners/cards", {
  key: () => `id-card-${learnerId.value}`,
  query: computed(() => ({ institution_id: institutionId.value, scope: "learners", ids: learnerId.value })),
  immediate: false,
  watch: false,
});
const card = computed(() => cardData.value?.data.learners[0] ?? null);
// The name, class or photo may have changed since the tab was last open.
watch([tab, institutionId], ([value, school]) => {
  if (value === "id-card" && school) void loadCard();
}, { immediate: true });
const cardLink = computed(() => localePath({
  path: "/id-cards",
  query: { school: institutionId.value, scope: "learners", ids: learnerId.value },
}));

/** What staff look for first, without opening a tab. */
const glance = computed(() => {
  const value = learner.value;
  if (!value) return [];
  const contact = value.guardians.find(link => link.is_emergency_contact)
    ?? value.guardians.find(link => link.is_primary)
    ?? value.guardians[0];
  return [
    {
      key: "class",
      icon: "i-lucide-users-round",
      label: terms.value.class,
      value: value.current_enrolment?.class_name ?? t("learners.notPlaced"),
      href: undefined,
    },
    {
      key: "age",
      icon: "i-lucide-cake",
      label: t("learners.glance.age"),
      value: value.date_of_birth
        ? t("learners.profile.age", {
            age: ageInYears(value.date_of_birth),
          })
        : show(null),
      href: undefined,
    },
    {
      key: "since",
      icon: "i-lucide-calendar-plus",
      label: t("learners.glance.since"),
      value: formatDay(value.admission_date, locale.value),
      href: undefined,
    },
    {
      key: "contact",
      icon: "i-lucide-phone",
      label: contact
        ? `${contact.guardian.first_name} ${contact.guardian.last_name}`
        : t("learners.glance.contact"),
      value: contact
        ? formatPhone(contact.guardian.phone)
        : show(null),
      href: contact
        ? `tel:${contact.guardian.phone}`
        : undefined,
    },
  ];
});

function show(value: string | null | undefined): string {
  return value || t("learners.profile.notRecorded");
}

const personal = computed(() => {
  const value = learner.value;
  if (!value) return [];
  return [
    {
      icon: "i-lucide-user",
      label: t("learners.form.firstName"),
      value: value.first_name,
    },
    {
      icon: "i-lucide-user",
      label: t("learners.form.middleName"),
      value: show(value.middle_name),
    },
    {
      icon: "i-lucide-id-card",
      label: t("learners.form.lastName"),
      value: value.last_name,
    },
    {
      icon: "i-lucide-smile",
      label: t("learners.form.preferredName"),
      value: show(value.preferred_name),
    },
    {
      icon: "i-lucide-cake",
      label: t("learners.form.dateOfBirth"),
      value: value.date_of_birth
        ? `${formatDay(value.date_of_birth, locale.value)} · ${t("learners.profile.age", {
          age: ageInYears(value.date_of_birth),
        })}`
        : show(null),
    },
    {
      icon: "i-lucide-user-round",
      label: t("learners.form.sex"),
      value: value.sex
        ? t(`learners.sex.${value.sex}`)
        : show(null),
    },
    {
      icon: "i-lucide-flag",
      label: t("learners.form.nationality"),
      value: show(countryName(value.nationality)),
    },
    {
      icon: "i-lucide-fingerprint",
      label: t("learners.form.nationalId"),
      value: show(value.national_id),
      mono: true,
    },
    {
      icon: "i-lucide-languages",
      label: t("learners.form.homeLanguage"),
      value: show(value.home_language),
    },
    {
      icon: "i-lucide-heart-handshake",
      label: t("learners.form.religion"),
      value: show(value.religion),
    },
  ];
});

const school = computed(() => {
  const value = learner.value;
  if (!value) return [];
  return [
    {
      icon: "i-lucide-hash",
      label: t("learners.form.admissionNumber"),
      value: value.admission_number,
      mono: true,
    },
    {
      icon: "i-lucide-calendar-plus",
      label: t("learners.form.admissionDate"),
      value: formatDay(value.admission_date, locale.value),
    },
    { icon: "i-lucide-users-round", label: terms.value.class, value: value.current_enrolment?.class_name ?? t("learners.notPlaced") },
    ...(institution.value?.boarding && institution.value.boarding !== "day"
      ? [
          {
            icon: "i-lucide-bed",
            label: t("learners.form.residency"),
            value: t(`learners.residency.${value.residency}`),
          },
        ]
      : []),
    ...(houses.value.length > 0
      ? [
          {
            icon: "i-lucide-house",
            label: t("learners.form.house"),
            value: show(houseName.value),
          },
        ]
      : []),
    ...(externalExam.value || value.exam_index_number
      ? [
          {
            icon: "i-lucide-ticket",
            label: externalExam.value
              ? t("learners.form.examIndex", { exam: externalExam.value })
              : t("learners.form.examIndexGeneric"),
            value: show(value.exam_index_number),
            mono: true,
          },
        ]
      : []),
    {
      icon: "i-lucide-school",
      label: t("learners.form.previousSchool"),
      value: show(value.previous_school),
    },
    ...(value.left_on
      ? [
          {
            icon: "i-lucide-log-out",
            label: t("learners.profile.leftOn"),
            value: formatDay(value.left_on, locale.value),
          },
        ]
      : []),
    ...(value.status_reason
      ? [
          {
            icon: "i-lucide-message-square-text",
            label: t("learners.status.reason"),
            value: value.status_reason,
          },
        ]
      : []),
  ];
});

function countryName(code: string | null): string | null {
  if (!code) return null;
  try {
    return new Intl.DisplayNames([locale.value], { type: "region" }).of(code) ?? code;
  }
  catch {
    return code;
  }
}

const enrolmentColumns = computed<TableColumn<Learner["enrolments"][number]>[]>(() => [
  {
    accessorKey: "academic_year_name",
    header: t("learners.enrolment.year"),
  },
  { accessorKey: "class_name", header: terms.value.class },
  {
    accessorKey: "enrolled_on",
    header: t("learners.enrolment.period"),
  },
  {
    accessorKey: "status",
    header: t("common.status"),
  },
]);

const actionItems = computed<DropdownMenuItem[][]>(() => {
  const value = learner.value;
  if (!value) return [];
  const enrolment = value.current_enrolment;
  const leaving = [
    "graduated",
    "transferred",
    "withdrawn",
    "deceased",
  ].includes(value.status);
  const items: DropdownMenuItem[][] = [
    placing.value
      ? []
      : [
          ...(enrolment
            ? [
                {
                  label: t("learners.enrolment.moveTitle", {
                    class: terms.value.class.toLowerCase(),
                  }),
                  icon: "i-lucide-arrow-right-left",
                  onSelect: () => openEnrolment("move"),
                },
                {
                  label: t("learners.enrolment.endTitle"),
                  icon: "i-lucide-circle-stop",
                  onSelect: () => openEnrolment("end"),
                },
              ]
            : leaving
              ? []
              : [
                  {
                    label: t("learners.enrolment.enrolTitle", {
                      class: terms.value.class.toLowerCase(),
                    }),
                    icon: "i-lucide-log-in",
                    onSelect: () => openEnrolment("enrol"),
                  },
                ]),
          {
            label: t("learners.status.title"),
            icon: "i-lucide-user-cog",
            onSelect: () => {
              statusOpen.value = true;
            },
          },
        ],
    [
      value.has_portal_access
        ? {
            label: t("learners.access.remove"),
            icon: "i-lucide-user-x",
            color: "error",
            onSelect: () => {
              void removeAccess({
                type: "learner",
                id: value.id,
                name: value.first_name,
                email: null,
              });
            },
          }
        : {
            label: t("learners.access.action"),
            icon: "i-lucide-mail-plus",
            onSelect: () => openAccess({
              type: "learner",
              id: value.id,
              name: value.first_name,
              email: null,
            }),
          },
    ],
  ];
  // Access to the portal starts with an email, which only the server sends.
  return (online.value
    ? items
    : items.slice(0, 1)).filter(group => group.length > 0);
});

function openEnrolment(action: EnrolmentAction) {
  enrolmentAction.value = action;
  enrolmentOpen.value = true;
}

function openGuardian(link: LearnerGuardian | null) {
  editingLink.value = link;
  guardianOpen.value = true;
}

function replace(value: Learner) {
  // Without its own changes: `learner` puts those on top.
  if (online.value && !unsentIds.value.replaceAll(",", "")) data.value = { data: value };
  else void refresh();
}

function guardianSubject(link: LearnerGuardian): AccessSubject {
  return {
    type: "guardian",
    id: link.guardian.id,
    name: `${link.guardian.first_name} ${link.guardian.last_name}`,
    email: link.guardian.email,
  };
}

function openAccess(subject: AccessSubject) {
  accessFor.value = subject;
  accessOpen.value = true;
}

async function removeAccess(subject: AccessSubject) {
  const ok = await confirm({
    type: "delete",
    title: t("learners.access.removeTitle", { name: subject.name }),
    description: t("learners.access.removeDescription"),
    confirmLabel: t("learners.access.remove"),
  });
  if (!ok) return;
  const result = await run(() => $fetch("/api/learners/access", {
    method: "DELETE",
    query: { subject_type: subject.type, subject_id: subject.id },
  }));
  if (result) await refresh();
}

async function removeGuardian(link: LearnerGuardian) {
  const name = `${link.guardian.first_name} ${link.guardian.last_name}`;
  const confirmed = await confirm({
    type: "delete",
    title: t("learners.guardian.removeConfirm.title", { name }),
    description: t("learners.guardian.removeConfirm.description"),
    confirmLabel: t("learners.guardian.remove"),
  });
  if (!confirmed || !learner.value) return;

  const { id, institution_id } = learner.value;
  const saved = await saveRequest.run<LearnerResponse>(`guardian:${id}:${link.guardian.id}`, {
    action: "guardian_remove",
    method: "DELETE",
    path: `/api/learners/${id}/guardians/${link.guardian.id}`,
    institution_id,
    learner_id: id,
    name: learnerFullName(learner.value),
    detail: name,
    open: `/learners/${id}?tab=guardians`,
  });
  if (saved?.state === "sent" && saved.result) replace(saved.result.data);
}

const flagKeys = [
  ["is_primary", "isPrimary"],
  ["is_emergency_contact", "isEmergencyContact"],
  ["is_fee_payer", "isFeePayer"],
  ["can_pick_up", "canPickUp"],
  ["lives_with", "livesWith"],
] as const;

function flags(link: LearnerGuardian) {
  return flagKeys.filter(([field]) => link[field]).map(([, key]) => key);
}
</script>

<template>
  <div class="space-y-6">
    <UButton
      :to="localePath('/learners')"
      :label="t('learners.profile.back')"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="link"
      class="-ms-2.5"
    />

    <div v-auto-animate>
      <div
        v-if="loading"
        key="loading"
        class="space-y-6"
      >
        <div class="flex items-center gap-4">
          <USkeleton class="size-16 rounded-full" />

          <div class="space-y-2">
            <USkeleton class="h-6 w-56" />

            <USkeleton class="h-4 w-40" />
          </div>
        </div>

        <SettingsSkeleton :rows="4" />
      </div>

      <AppLoadError
        v-else-if="error || !learner"
        key="error"
        :title="t('learners.profile.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else
        key="profile"
        class="space-y-8"
      >
        <header class="flex flex-wrap items-start justify-between gap-6 animate-rise">
          <div class="flex min-w-0 items-center gap-4">
            <LearnersAvatar
              :learner-id="learner.id"
              :name="learnerFullName(learner)"
              :version="learner.photo_version"
              class="size-20 text-2xl"
            />

            <div class="min-w-0 space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="truncate type-app-title text-highlighted">
                  {{ learnerFullName(learner) }}
                </h1>

                <UBadge
                  :label="t(`learners.statuses.${learner.status}`)"
                  :color="learnerStatusColor[learner.status]"
                  variant="subtle"
                />
              </div>

              <p class="flex flex-wrap items-center gap-x-2 text-sm text-muted">
                <span>{{ learner.admission_number || t("learners.numberLater") }}</span>

                <span class="text-dimmed">·</span>

                <span>{{ learner.current_enrolment?.class_name ?? t("learners.notPlaced") }}</span>

                <template v-if="learner.preferred_name">
                  <span class="text-dimmed">·</span>

                  <span>{{ t("learners.profile.knownAs", { name: learner.preferred_name }) }}</span>
                </template>
              </p>
            </div>
          </div>

          <div
            v-if="canManage"
            class="flex gap-2"
          >
            <UButton
              :label="t('common.edit')"
              icon="i-lucide-pencil"
              color="neutral"
              variant="outline"
              @click="editOpen = true"
            />

            <UPopover
              v-if="!admission"
              :content="{ align: 'end' }"
            >
              <UButton
                icon="i-lucide-camera"
                color="neutral"
                variant="outline"
                :aria-label="learner.photo_version ? t('learners.photo.change') : t('learners.photo.add')"
              />

              <template #content>
                <LearnersPhotoField
                  :learner-id="learner.id"
                  :institution-id="learner.institution_id"
                  :name="learnerFullName(learner)"
                  :version="learner.photo_version"
                  class="p-4"
                  @changed="replace({ ...learner, photo_version: $event })"
                />
              </template>
            </UPopover>

            <UDropdownMenu
              v-if="!admission && actionItems.length > 0"
              :items="actionItems"
              :content="{ align: 'end' }"
            >
              <UButton
                icon="i-lucide-ellipsis"
                color="neutral"
                variant="outline"
                :aria-label="t('common.more')"
              />
            </UDropdownMenu>
          </div>
        </header>

        <UAlert
          v-if="edit?.state === 'conflict'"
          color="warning"
          variant="subtle"
          icon="i-lucide-git-compare-arrows"
          :title="t('offline.changes.learnerConflict')"
          :actions="[{ label: t('offline.changes.choose'), color: 'warning', variant: 'outline', onClick: () => { choosing = true; } }]"
        />

        <UAlert
          v-else-if="(admission ?? edit)?.state === 'refused'"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="(admission ?? edit)?.problem?.title"
          :description="(admission ?? edit)?.problem?.description"
          :actions="[{ label: t('offline.changes.correct'), color: 'error', variant: 'outline', onClick: () => { editOpen = true; } }]"
        />

        <UAlert
          v-else-if="admission || edit"
          color="info"
          variant="subtle"
          icon="i-lucide-hard-drive-download"
          :title="t('offline.saved.title')"
          :description="t('offline.saved.description')"
        />

        <UAlert
          v-if="guardianConflict"
          color="warning"
          variant="subtle"
          icon="i-lucide-git-compare-arrows"
          :title="t('offline.changes.guardianConflict')"
          :actions="[{ label: t('offline.changes.choose'), color: 'warning', variant: 'outline', onClick: () => { choosingGuardian = true; } }]"
        />

        <OfflineWaitingList
          v-if="waitingItems.length > 0"
          :title="t('learners.offline.unsent')"
          :items="waitingItems"
        />

        <p
          v-if="!online && canManage"
          class="text-sm text-muted"
        >
          {{ t("learners.offline.profile") }}
        </p>

        <dl class="surface grid grid-cols-2 overflow-hidden xl:grid-cols-4 xl:divide-x xl:divide-default">
          <div
            v-for="item in glance"
            :key="item.key"
            class="min-w-0 space-y-1 p-5"
          >
            <dt class="flex items-center gap-2 text-sm text-muted">
              <UIcon
                :name="item.icon"
                class="size-4 shrink-0 text-primary"
              />

              <span class="truncate">{{ item.label }}</span>
            </dt>

            <dd class="break-words text-sm font-semibold tabular-nums text-highlighted sm:truncate sm:text-base">
              <ULink
                v-if="item.href"
                :href="item.href"
              >
                {{ item.value }}
              </ULink>

              <template v-else>
                {{ item.value }}
              </template>
            </dd>
          </div>
        </dl>

        <AppSectionSelect
          v-if="isMobile"
          v-model="tab"
          :items="sections"
          :label="t('learners.profile.sections')"
        />

        <UTabs
          v-model="tab"
          :items="tabs"
          variant="link"
          class="w-full"
          :ui="{ list: ['overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-default', isMobile ? 'hidden' : ''], trigger: 'shrink-0', content: 'md:pt-6' }"
        >
          <template #overview>
            <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_24rem]">
              <div class="min-w-0 space-y-6">
                <section
                  v-for="section in [
                    { key: 'personal', icon: 'i-lucide-user-round', rows: personal },
                    { key: 'school', icon: 'i-lucide-graduation-cap', rows: school },
                  ]"
                  :key="section.key"
                  class="surface overflow-hidden"
                >
                  <h3 class="flex items-center gap-2 border-b border-default px-5 py-3 text-sm font-semibold text-highlighted">
                    <UIcon
                      :name="section.icon"
                      class="size-5 text-primary"
                    />
                    {{ t(`learners.form.sections.${section.key}`) }}
                  </h3>

                  <dl class="divide-y divide-default">
                    <div
                      v-for="row in section.rows"
                      :key="row.label"
                      class="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,12rem)_1fr] sm:gap-4 sm:px-5"
                    >
                      <dt class="flex items-center gap-2 text-muted">
                        <UIcon
                          :name="row.icon"
                          class="size-4 shrink-0 text-dimmed"
                        />
                        {{ row.label }}
                      </dt>

                      <dd
                        class="min-w-0 break-words text-default"
                        :class="{ 'text-xs leading-5': 'mono' in row && row.mono }"
                      >
                        {{ row.value }}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section
                  v-if="learner.health"
                  class="surface overflow-hidden"
                >
                  <div class="flex items-center justify-between gap-3 border-b border-default px-5 py-3">
                    <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
                      <UIcon
                        name="i-lucide-heart-pulse"
                        class="size-5 text-primary"
                      />
                      {{ t("learners.form.sections.health") }}
                    </h3>

                    <span class="flex items-center gap-1.5 text-xs text-muted">
                      <UIcon
                        name="i-lucide-lock"
                        class="size-3.5 text-muted"
                      />
                      {{ t("learners.profile.restricted") }}
                    </span>
                  </div>

                  <dl class="divide-y divide-default">
                    <div
                      v-for="row in [
                        { icon: 'i-lucide-stethoscope', label: t('learners.form.medicalNotes'), value: learner.health.medical_notes },
                        { icon: 'i-lucide-accessibility', label: t('learners.form.specialNeeds'), value: learner.health.special_needs },
                      ]"
                      :key="row.label"
                      class="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,12rem)_1fr] sm:gap-4 sm:px-5"
                    >
                      <dt class="flex items-center gap-2 text-muted">
                        <UIcon
                          :name="row.icon"
                          class="size-4 shrink-0 text-dimmed"
                        />
                        {{ row.label }}
                      </dt>

                      <dd class="min-w-0 whitespace-pre-line break-words text-default">
                        {{ show(row.value) }}
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>

              <LearnersSummary
                v-if="institution && online && !admission"
                :learner="learner"
                :institution="institution"
                :assessment="canSeeAssessment"
                @open="tab = $event"
              />
            </div>
          </template>

          <template #id-card>
            <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <section class="surface space-y-5 p-5 sm:p-6">
                <USkeleton
                  v-if="(cardStatus === 'pending' || cardStatus === 'idle') && !card"
                  class="h-52 w-full"
                />

                <AppLoadError
                  v-else-if="cardError"
                  :title="t('learners.idCard.loadError')"
                  :error="cardError"
                  @retry="loadCard()"
                />

                <div
                  v-else-if="card && institution"
                  class="flex justify-center overflow-x-auto rounded-xl border border-default bg-muted/40 p-5"
                >
                  <LearnersIdCard
                    :key="card.photo_version ?? ''"
                    :learner="card"
                    :institution="institution"
                    :options="cardOptions"
                    :valid-until="cardData?.data.valid_until"
                    stacked
                  />
                </div>

                <AppEmpty
                  v-else
                  icon="i-lucide-id-card"
                  :title="t('learners.idCard.notActive')"
                  class="py-10"
                />

                <div
                  v-if="card"
                  class="flex justify-end"
                >
                  <UButton
                    :to="cardLink"
                    target="_blank"
                    :label="t('learners.idCard.print')"
                    icon="i-lucide-printer"
                  />
                </div>
              </section>

              <section class="surface space-y-4 p-5 sm:p-6">
                <h3 class="text-base font-semibold text-highlighted">
                  {{ t("learners.idCard.design") }}
                </h3>

                <LearnersIdCardOptions />
              </section>
            </div>
          </template>

          <template #guardians>
            <div class="space-y-4">
              <div
                v-if="canManage && !admission && learner.guardians.length > 0"
                class="flex justify-end"
              >
                <UButton
                  :label="t('learners.guardian.add')"
                  icon="i-lucide-plus"
                  @click="openGuardian(null)"
                />
              </div>

              <div v-auto-animate>
                <AppEmpty
                  v-if="learner.guardians.length === 0"
                  key="empty"
                  icon="i-lucide-users"
                  :title="t('learners.guardian.none.title')"
                  :description="t('learners.guardian.none.description')"
                  :actions="canManage && !admission ? [{ label: t('learners.guardian.add'), icon: 'i-lucide-plus', onClick: () => openGuardian(null) }] : []"
                  class="surface py-12"
                />

                <ul
                  v-else
                  key="list"
                  class="divide-y divide-default surface"
                >
                  <li
                    v-for="link in learner.guardians"
                    :key="link.guardian.id"
                    class="flex flex-wrap items-start justify-between gap-4 px-5 py-4"
                  >
                    <div class="min-w-0 space-y-1.5">
                      <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
                        {{ [link.guardian.title, link.guardian.first_name, link.guardian.last_name].filter(Boolean).join(" ") }}
                        <span class="text-sm font-normal text-muted">{{ t(`learners.relationships.${link.relationship}`) }}</span>
                      </p>

                      <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <ULink
                          :href="`tel:${link.guardian.phone}`"
                          class="flex items-center gap-1.5 tabular-nums text-default"
                        >
                          <UIcon
                            name="i-lucide-phone"
                            class="size-3.5 text-muted"
                          />
                          {{ formatPhone(link.guardian.phone) }}
                        </ULink>

                        <ULink
                          v-if="link.guardian.alt_phone"
                          :href="`tel:${link.guardian.alt_phone}`"
                          class="tabular-nums text-muted"
                        >
                          {{ formatPhone(link.guardian.alt_phone) }}
                        </ULink>

                        <ULink
                          v-if="link.guardian.email"
                          :href="`mailto:${link.guardian.email}`"
                          class="flex items-center gap-1.5 text-default"
                        >
                          <UIcon
                            name="i-lucide-mail"
                            class="size-3.5 text-muted"
                          />
                          {{ link.guardian.email }}
                        </ULink>
                      </p>

                      <p
                        v-if="link.guardian.occupation || link.guardian.address"
                        class="text-sm text-muted"
                      >
                        {{ [link.guardian.occupation, link.guardian.address].filter(Boolean).join(" · ") }}
                      </p>

                      <div
                        v-if="flags(link).length > 0"
                        class="flex flex-wrap gap-1.5 pt-1"
                      >
                        <UBadge
                          v-for="flag in flags(link)"
                          :key="flag"
                          :label="t(`learners.guardian.flags.${flag}`)"
                          :color="flag === 'isPrimary' ? 'primary' : 'neutral'"
                          variant="subtle"
                          size="sm"
                        />
                      </div>
                    </div>

                    <div
                      v-if="canManage && !admission && !beingRemoved(link.guardian.id)"
                      class="flex gap-1"
                    >
                      <UButton
                        v-if="online"
                        :label="link.guardian.has_portal_access ? t('learners.access.remove') : t('learners.access.action')"
                        :color="link.guardian.has_portal_access ? 'error' : 'neutral'"
                        variant="ghost"
                        size="sm"
                        @click="link.guardian.has_portal_access ? removeAccess(guardianSubject(link)) : openAccess(guardianSubject(link))"
                      />

                      <UButton
                        icon="i-lucide-pencil"
                        color="neutral"
                        variant="ghost"
                        size="sm"
                        :aria-label="t('learners.guardian.edit')"
                        @click="openGuardian(link)"
                      />

                      <UButton
                        icon="i-lucide-trash-2"
                        color="error"
                        variant="ghost"
                        size="sm"
                        :aria-label="t('learners.guardian.remove')"
                        @click="removeGuardian(link)"
                      />
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </template>

          <template #enrolments>
            <div class="space-y-4">
              <div
                v-if="canManage && !admission && !placing && !learner.current_enrolment && !['graduated', 'transferred', 'withdrawn', 'deceased'].includes(learner.status)"
                class="flex justify-end"
              >
                <UButton
                  :label="t('learners.enrolment.enrolTitle', { class: terms.class.toLowerCase() })"
                  icon="i-lucide-log-in"
                  @click="openEnrolment('enrol')"
                />
              </div>

              <AppEmpty
                v-if="learner.enrolments.length === 0"
                icon="i-lucide-users-round"
                :title="t('learners.enrolment.none.title', { class: terms.class.toLowerCase() })"
                :description="t('learners.enrolment.none.description')"
                class="surface py-12"
              />

              <AppDataTable
                v-else
                :data="learner.enrolments"
                :columns="enrolmentColumns"
              >
                <template #class_name-cell="{ row }">
                  <p class="font-medium text-highlighted">
                    {{ row.original.class_name }}
                  </p>

                  <p
                    v-if="row.original.level_name || row.original.programme_name"
                    class="text-xs text-muted"
                  >
                    {{ [row.original.level_name, row.original.programme_name].filter(Boolean).join(" · ") }}
                  </p>
                </template>

                <template #enrolled_on-cell="{ row }">
                  <span class="tabular-nums">
                    {{ formatDay(row.original.enrolled_on, locale) }}
                    –
                    {{ row.original.left_on ? formatDay(row.original.left_on, locale) : t("learners.enrolment.ongoing") }}
                  </span>

                  <p
                    v-if="row.original.reason"
                    class="text-xs text-muted"
                  >
                    {{ row.original.reason }}
                  </p>
                </template>

                <template #status-cell="{ row }">
                  <UBadge
                    :label="t(`learners.enrolmentStatuses.${row.original.status}`)"
                    :color="enrolmentStatusColor[row.original.status]"
                    variant="subtle"
                    size="sm"
                  />
                </template>
              </AppDataTable>
            </div>
          </template>

          <template #fees>
            <FeesLearnerAccount
              v-if="learner && institution"
              :institution="institution"
              :learner-id="learner.id"
            />
          </template>

          <template #attendance>
            <AttendanceLearnerSummary
              v-if="learner"
              :learner-id="learner.id"
              :institution-id="learner.institution_id"
            />
          </template>

          <template #assessment>
            <AssessmentLearnerSummary
              v-if="learner"
              :learner-id="learner.id"
              :institution-id="learner.institution_id"
            />
          </template>
        </UTabs>

        <template v-if="canManage">
          <LearnersLearnerForm
            v-if="institution"
            v-model:open="editOpen"
            :institution="institution"
            :learner="learner"
            :years="years"
            :levels="levels"
            :classes="classes"
            :houses="houses"
            @saved="replace"
          />

          <OfflineLearnerConflict
            v-if="edit?.state === 'conflict'"
            v-model:open="choosing"
            :change="edit"
          />

          <OfflineGuardianConflict
            v-if="guardianConflict"
            v-model:open="choosingGuardian"
            :change="guardianConflict"
          />

          <LearnersStatusForm
            v-model:open="statusOpen"
            :learner="learner"
            @saved="replace"
          />

          <LearnersGuardianForm
            v-model:open="guardianOpen"
            :learner="learner"
            :link="editingLink"
            :country="institution?.country_code ?? null"
            @saved="replace"
          />

          <LearnersEnrolmentForm
            v-model:open="enrolmentOpen"
            :learner="learner"
            :action="enrolmentAction"
            :enrolment="learner.current_enrolment"
            :years="years"
            :classes="classes"
            @saved="replace"
          />
        </template>
      </div>
    </div>

    <LearnersAccessForm
      v-if="accessFor"
      v-model:open="accessOpen"
      :subject-type="accessFor.type"
      :subject-id="accessFor.id"
      :name="accessFor.name"
      :email="accessFor.email"
      @saved="refresh()"
    />
  </div>
</template>
