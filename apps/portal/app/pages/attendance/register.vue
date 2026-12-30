<script lang="ts" setup>
import type {
  AbsenceReason,
  AttendanceStatus,
  ClassRegister,
  Institution,
  RegisterLearner,
  RegisterSession,
} from "@athena/contracts";
import type { SelectMenuItem } from "@nuxt/ui";
import { absenceReasonSchema, localDate, REASON_STATUSES, registerSessionSchema } from "@athena/contracts";
import { marksOf, mergeRegister, withRegisterChange } from "~/lib/device/registerChange";

const { institution } = defineProps<{
  institution: Institution;
}>();

definePageMeta({
  pageHeading: false,
});

type MarkDraft = {
  status: AttendanceStatus;
  reason: AbsenceReason | null;
  minutes_late: number | null;
  note: string;
};

const { t, locale } = useI18n();
const confirm = useConfirm();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const { showResult } = useServerToast();
const savedOnDevice = useSavedOnDevice();
const { saveRegister, queuedRegister } = useOffline();
const terms = useAcademicTerms();

function queryString(key: string): string | undefined {
  const value = route.query[key];
  return typeof value === "string" && value
    ? value
    : undefined;
}

const classId = computed<string | undefined>(() => queryString("class"));
const date = computed<string | undefined>(() => {
  const value = queryString("date");
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : undefined;
});
/** Always sent, so a register kept on this device is never taken for another day's. */
const shownDate = computed<string>(() => date.value ?? localDate(institution.timezone));
const session = computed<RegisterSession>(() => {
  const parsed = registerSessionSchema.safeParse(queryString("session"));
  return parsed.success
    ? parsed.data
    : "daily";
});

const { data, status: fetchStatus, error, refresh } = useCachedFetch<{ data: ClassRegister }>("/api/attendance/register", {
  key: () => `attendance-register-${classId.value}-${shownDate.value}-${session.value}`,
  query: {
    institution_id: institution.id,
    class_group_id: classId,
    date: shownDate,
    session,
  },
  immediate: Boolean(classId.value),
});

const register = ref<ClassRegister | null>(null);
const marks = ref<Record<string, MarkDraft>>({});
const saved = ref<Record<string, AttendanceStatus>>({});
const search = ref<string>("");
const saving = ref<boolean>(false);
const errorMessage = ref<string>("");
const conflict = ref<boolean>(false);
const correctionOpen = ref<boolean>(false);
const correctionReason = ref<string>("");
const pendingSubmit = ref<boolean>(false);
/** The dialog where a person chooses between their marks and somebody else's. */
const choosing = ref<boolean>(false);
/** The marks as last loaded or saved, to tell whether anything changed. */
const snapshot = ref<string>("{}");

/** What this person saved here and the server does not have yet, or refused. */
const queued = computed(() => (classId.value
  ? queuedRegister({ class_group_id: classId.value, date: shownDate.value, session: session.value })
  : null));

/** The server's register with this person's own unsent marks on top. */
function withQueued(value: ClassRegister): ClassRegister {
  const change = queued.value;
  if (!change) return value;
  if (change.state === "waiting") return withRegisterChange(value, change.payload);
  if (change.state === "conflict") return withRegisterChange(value, { marks: change.payload.marks, submit: false });
  const merged = mergeRegister(change.payload, value);
  return withRegisterChange(value, {
    marks: "payload" in merged
      ? merged.payload.marks
      : merged.conflict.merged,
    submit: false,
  });
}

/** The next load follows a change that was sent, so what is being typed stays. */
let keepTyping = false;

function load(server: ClassRegister) {
  const typed = marks.value;
  const shown = JSON.parse(snapshot.value) as Record<string, MarkDraft>;
  const value = withQueued(server);
  register.value = value;
  const next: Record<string, MarkDraft> = {};
  const stored: Record<string, AttendanceStatus> = {};
  for (const learner of value.learners) {
    if (!learner.mark) {
      // An approved absence is filled in for the teacher, who can still change it.
      if (learner.approved_absence && value.editable) {
        next[learner.learner_id] = {
          status: statusForAbsence(learner.approved_absence),
          reason: learner.approved_absence,
          minutes_late: null,
          note: "",
        };
      }
      continue;
    }
    next[learner.learner_id] = {
      status: learner.mark.status,
      reason: learner.mark.reason,
      minutes_late: learner.mark.minutes_late,
      note: learner.mark.note ?? "",
    };
    stored[learner.learner_id] = learner.mark.status;
  }
  marks.value = next;
  // What waits to be sent counts as saved; what the school refused does not.
  saved.value = queued.value?.state === "refused"
    ? Object.fromEntries(Object.entries(marksOf(server)).map(([learnerId, mark]) => [learnerId, mark.status]))
    : stored;
  // A refused save still has to be saved again.
  snapshot.value = queued.value?.state === "refused"
    ? "{}"
    : JSON.stringify(next);
  if (keepTyping) marks.value = keepTyped(typed, shown, next);
}

async function refreshAfterSending() {
  keepTyping = true;
  await refresh();
  await nextTick();
  keepTyping = false;
}

// Once the page is shown: the server renders it without the marks, and the first view has to match that.
onMounted(() => {
  watch(() => data.value?.data, (value) => {
    if (value) load(value);
  }, { immediate: true });
});

// Another date, session or class: what is on screen must not pass for it while it loads.
watch([classId, date, session], () => {
  if (!data.value) register.value = null;
});

const loading = computed<boolean>(() => fetchStatus.value === "pending" && !register.value);
const editable = computed<boolean>(() => Boolean(register.value?.editable) && queued.value?.state !== "conflict");
const submitted = computed<boolean>(() => register.value?.status === "submitted");
const dirty = computed<boolean>(() => JSON.stringify(marks.value) !== snapshot.value);

// It was sent, refused or discarded in the meantime, perhaps in another tab.
watch(() => queued.value && `${queued.value.id}-${queued.value.state}`, async (now) => {
  if (saving.value) return;
  // Gone means the server has it: what this page loaded before is old now.
  if (!now) {
    savedOnDevice.hide();
    await refreshAfterSending();
  }
  if (data.value && !dirty.value && !saving.value) load(data.value.data);
});

const learners = computed<RegisterLearner[]>(() => register.value?.learners ?? []);

const visibleLearners = computed<RegisterLearner[]>(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle) return learners.value;
  return learners.value.filter(learner =>
    `${learnerFullName(learner)} ${learner.preferred_name ?? ""} ${learner.admission_number}`.toLowerCase().includes(needle));
});

const counts = computed(() => {
  const result: Record<AttendanceStatus | "unmarked", number> = {
    present: 0,
    late: 0,
    absent: 0,
    excused: 0,
    sick: 0,
    suspended: 0,
    remote: 0,
    not_expected: 0,
    unmarked: 0,
  };
  for (const learner of learners.value) {
    const mark = marks.value[learner.learner_id];
    result[mark?.status ?? "unmarked"]++;
  }
  return result;
});

const summaryChips = computed(() =>
  ([
    "present",
    "late",
    "absent",
    "excused",
    "sick",
    "suspended",
    "remote",
    "not_expected",
  ] as const)
    .filter(value => counts.value[value] > 0 || value === "present" || value === "absent")
    .map(value => ({
      key: value,
      label: t(`attendance.statuses.${value}`),
      count: counts.value[value],
      ...attendanceStatusUi[value],
    })));

const reasonItems = computed<SelectMenuItem[]>(() =>
  absenceReasonSchema.options.map(value => ({
    label: t(`attendance.reasons.${value}`),
    value,
  })));

function setStatus(learnerId: string, status: AttendanceStatus) {
  const current = marks.value[learnerId];
  marks.value = {
    ...marks.value,
    [learnerId]: {
      status,
      reason: REASON_STATUSES.includes(status)
        ? current?.reason ?? null
        : null,
      minutes_late: status === "late"
        ? current?.minutes_late ?? null
        : null,
      note: current?.note ?? "",
    },
  };
}

function updateMark(learnerId: string, patch: Partial<MarkDraft>) {
  const current = marks.value[learnerId];
  if (!current) return;
  marks.value = {
    ...marks.value,
    [learnerId]: {
      ...current,
      ...patch,
    },
  };
}

/** Marks everyone still without a mark as present; one tap for a full class. */
function markRestPresent() {
  const next = { ...marks.value };
  for (const learner of learners.value) {
    if (!next[learner.learner_id]) {
      next[learner.learner_id] = {
        status: "present",
        reason: null,
        minutes_late: null,
        note: "",
      };
    }
  }
  marks.value = next;
}

/** Submitted marks whose status changed: these need a reason and are kept as corrections. */
const changedStatuses = computed<number>(() =>
  Object.entries(saved.value).filter(([learnerId, status]) => marks.value[learnerId]?.status !== status).length);

const sessionLinks = computed(() =>
  (register.value?.sessions ?? []).map(value => ({
    label: t(`attendance.sessions.${value}`),
    value,
  })));

function goToSession(value: string | number) {
  void router.replace({
    query: {
      ...route.query,
      session: String(value),
    },
  });
}

const backLink = computed(() =>
  localePath({
    path: "/attendance",
    query: { date: register.value?.date ?? date.value },
  }));

const lockedMessage = computed<string>(() => {
  const reason = register.value?.locked_reason;
  return reason
    ? t(`attendance.register.locked.${reason}`)
    : "";
});

const stateLabel = computed<{ label: string; color: "neutral" | "warning" | "success" }>(() => {
  if (!register.value?.status) {
    return {
      label: t("attendance.state.notStarted"),
      color: "neutral",
    };
  }
  if (register.value.status === "draft") {
    return {
      label: t("attendance.state.draftShort"),
      color: "warning",
    };
  }
  return {
    label: t("attendance.state.submitted"),
    color: "success",
  };
});

async function requestSave(submit: boolean) {
  errorMessage.value = "";
  if (submitted.value && changedStatuses.value > 0) {
    pendingSubmit.value = submit;
    correctionReason.value = "";
    correctionOpen.value = true;
    return;
  }
  if (submit) {
    const confirmed = await confirm({
      icon: "i-lucide-clipboard-check",
      title: t("confirm.register.title"),
      description: t("confirm.register.description"),
      details: summaryChips.value.map(chip => ({
        label: chip.label,
        value: String(chip.count),
      })),
      confirmLabel: t("confirm.register.action"),
    });
    if (!confirmed) return;
  }
  void save(submit, null);
}

/** Keeps the save on this device until the server has answered. False when this device cannot store it. */
async function saveOnDevice(submit: boolean, reason: string | null): Promise<boolean> {
  const server = data.value?.data;
  if (!server) return false;
  const outcome = await saveRegister({
    institution_id: institution.id,
    class_group_id: server.class_group_id,
    class_name: server.class_name,
    date: server.date,
    session: server.session,
    version: server.version,
    base: marksOf(server),
    submit,
    correction_reason: reason,
    marks: Object.fromEntries(Object.entries(marks.value).map(([learnerId, mark]) => [
      learnerId,
      { ...mark, note: mark.note.trim() || null },
    ])),
  });
  if (!outcome) return false;

  correctionOpen.value = false;
  if (outcome.state === "sent") {
    const result = outcome.result as { data: ClassRegister } | null;
    if (!result) {
      await refresh();
      return true;
    }
    data.value = { data: result.data };
    load(result.data);
    showResult(result);
  }
  else if (outcome.state === "waiting") {
    load(server);
    savedOnDevice.show();
  }
  else if (outcome.state === "refused") {
    errorMessage.value = outcome.change.problem?.description ?? t("attendance.register.saveError");
  }
  else {
    load(server);
    choosing.value = true;
  }
  return true;
}

async function save(submit: boolean, reason: string | null) {
  if (!register.value) return;
  saving.value = true;
  errorMessage.value = "";
  conflict.value = false;
  try {
    if (await saveOnDevice(submit, reason)) return;
    const result = await $fetch<{ data: ClassRegister }>("/api/attendance/register", {
      method: "PUT",
      body: {
        institution_id: institution.id,
        class_group_id: register.value.class_group_id,
        date: register.value.date,
        session: register.value.session,
        version: register.value.version,
        submit,
        correction_reason: reason,
        marks: Object.entries(marks.value).map(([learnerId, mark]) => ({
          learner_id: learnerId,
          status: mark.status,
          reason: mark.reason,
          minutes_late: mark.minutes_late,
          note: mark.note,
        })),
      },
    });
    load(result.data);
    correctionOpen.value = false;
    showResult(result);
  }
  catch (failure) {
    const code = (failure as { data?: { statusText?: string } }).data?.statusText;
    conflict.value = code === "REGISTER_CHANGED";
    errorMessage.value = messageFromError(failure, t("attendance.register.saveError"));
    correctionOpen.value = false;
  }
  finally {
    saving.value = false;
  }
}

async function reload() {
  conflict.value = false;
  errorMessage.value = "";
  await refresh();
}

function confirmCorrection() {
  const reason = correctionReason.value.trim();
  if (!reason) return;
  void save(pendingSubmit.value, reason);
}

/** Leaving with unsaved marks loses them; ask first. */
useUnsavedChanges(() => dirty.value && editable.value && !saving.value);
onBeforeRouteLeave(async () => {
  if (!dirty.value || !editable.value || saving.value) return true;
  return confirm({
    type: "warning",
    title: t("confirm.leave.title"),
    description: t("attendance.register.leaveWarning"),
    confirmLabel: t("confirm.leave.action"),
  });
});
</script>

<template>
  <div class="space-y-6">
    <UButton
      :label="t('attendance.register.back')"
      :to="backLink"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
      class="-ms-2.5"
    />

    <div v-auto-animate>
      <AppEmpty
        v-if="!classId"
        key="no-class"
        icon="i-lucide-clipboard-check"
        :title="t('attendance.register.noClass')"
        class="surface py-16"
      />

      <SettingsSkeleton
        v-else-if="loading"
        key="loading"
        :rows="6"
      />

      <AppLoadError
        v-else-if="error && !register"
        key="error"
        :title="t('attendance.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <div
        v-else-if="register"
        key="register"
        class="space-y-6"
      >
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div class="space-y-1">
            <h1 class="flex flex-wrap items-center gap-3 type-app-title text-highlighted">
              {{ register.class_name }}
              <UBadge
                :label="stateLabel.label"
                :color="stateLabel.color"
                variant="subtle"
              />
            </h1>

            <p class="text-sm text-muted">
              <template v-if="register.level_name">
                {{ register.level_name }} ·
              </template>
              {{ formatDay(register.date, locale) }}
              · {{ register.period?.name ?? register.year.name }}
            </p>
          </div>

          <UTabs
            v-if="sessionLinks.length > 1"
            :items="sessionLinks"
            :model-value="register.session"
            :content="false"
            size="sm"
            class="w-auto"
            @update:model-value="goToSession"
          />
        </div>

        <UAlert
          v-if="!register.editable"
          color="neutral"
          variant="subtle"
          icon="i-lucide-lock"
          :title="lockedMessage"
        />

        <div
          v-auto-animate
          class="space-y-3"
        >
          <UAlert
            v-if="queued?.state === 'conflict'"
            key="conflict"
            color="warning"
            variant="subtle"
            icon="i-lucide-git-compare-arrows"
            :title="t('offline.changes.conflict')"
            :actions="[{ label: t('offline.changes.choose'), color: 'warning', variant: 'outline', onClick: () => { choosing = true; } }]"
          />

          <UAlert
            v-else-if="queued?.state === 'waiting' && !saving"
            key="waiting"
            color="info"
            variant="subtle"
            icon="i-lucide-hard-drive-download"
            :title="t('offline.saved.title')"
            :description="t('offline.saved.description')"
          />

          <UAlert
            v-else-if="queued?.problem && !errorMessage"
            key="refused"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="queued.problem.title"
            :description="queued.problem.description"
          />

          <UAlert
            v-if="errorMessage"
            key="save-error"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="errorMessage"
            :actions="conflict
              ? [{ label: t('attendance.register.reload'), color: 'error', variant: 'outline', onClick: () => reload() }]
              : []"
          />
        </div>

        <AppEmpty
          v-if="learners.length === 0"
          icon="i-lucide-clipboard-check"
          :title="t('attendance.register.empty.title', { class: terms.class.toLowerCase() })"
          :description="t('attendance.register.empty.description')"
          class="surface py-16"
        />

        <template v-else>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <UInput
              v-model="search"
              icon="i-lucide-search"
              :placeholder="t('attendance.register.search')"
              :aria-label="t('attendance.register.search')"
              class="w-full sm:w-64"
            />

            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span
                v-for="chip in summaryChips"
                :key="chip.key"
                class="flex items-center gap-1.5 text-muted"
              >
                <UIcon
                  :name="chip.icon"
                  class="size-4"
                  :class="[chip.text]"
                />
                {{ chip.label }}
                <span class="font-semibold text-highlighted tabular-nums">{{ chip.count }}</span>
              </span>

              <span
                v-if="counts.unmarked > 0"
                class="flex items-center gap-1.5 text-muted"
              >
                <UIcon
                  name="i-lucide-circle-dashed"
                  class="size-4 text-dimmed"
                />
                {{ t("attendance.register.unmarked") }}
                <span class="font-semibold text-highlighted tabular-nums">{{ counts.unmarked }}</span>
              </span>
            </div>
          </div>

          <ul class="surface divide-y divide-default overflow-hidden rounded-xl">
            <li
              v-for="learner in visibleLearners"
              :key="learner.learner_id"
              v-auto-animate
              class="space-y-3 px-4 py-3 sm:px-5"
            >
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="truncate font-medium text-highlighted">
                    {{ learnerDisplayName(learner) }}
                  </p>

                  <p class="flex flex-wrap items-center gap-2 text-sm text-muted">
                    {{ learner.admission_number }}
                    <UBadge
                      v-if="learner.learner_status !== 'active'"
                      :label="t(`learners.statuses.${learner.learner_status}`)"
                      :color="learnerStatusColor[learner.learner_status]"
                      variant="subtle"
                      size="sm"
                    />

                    <UBadge
                      v-if="learner.approved_absence"
                      :label="t('attendance.register.approvedAbsence')"
                      icon="i-lucide-message-square-text"
                      color="info"
                      variant="subtle"
                      size="sm"
                    />
                  </p>
                </div>

                <AttendanceMarkButtons
                  :status="marks[learner.learner_id]?.status ?? null"
                  :disabled="!editable"
                  :name="learnerDisplayName(learner)"
                  @change="setStatus(learner.learner_id, $event)"
                />
              </div>

              <div
                v-if="marks[learner.learner_id] && (REASON_STATUSES.includes(marks[learner.learner_id]!.status) || marks[learner.learner_id]!.note)"
                class="grid gap-3 sm:grid-cols-[12rem_8rem_1fr]"
              >
                <USelectMenu
                  v-if="REASON_STATUSES.includes(marks[learner.learner_id]!.status)"
                  :model-value="marks[learner.learner_id]!.reason ?? undefined"
                  :items="reasonItems"
                  value-key="value"
                  :placeholder="t('attendance.register.reason')"
                  :aria-label="t('attendance.register.reason')"
                  :disabled="!editable"
                  size="sm"
                  @update:model-value="updateMark(learner.learner_id, { reason: ($event as AbsenceReason | undefined) ?? null })"
                />

                <UInputNumber
                  v-if="marks[learner.learner_id]!.status === 'late'"
                  :model-value="marks[learner.learner_id]!.minutes_late ?? undefined"
                  :min="0"
                  :max="600"
                  :placeholder="t('attendance.register.minutes')"
                  :aria-label="t('attendance.register.minutes')"
                  :disabled="!editable"
                  size="sm"
                  @update:model-value="updateMark(learner.learner_id, { minutes_late: $event ?? null })"
                />

                <UInput
                  :model-value="marks[learner.learner_id]!.note"
                  :placeholder="t('attendance.register.note')"
                  :aria-label="t('attendance.register.note')"
                  :maxlength="300"
                  :disabled="!editable"
                  size="sm"
                  :class="marks[learner.learner_id]!.status === 'late' ? '' : 'sm:col-span-2'"
                  @update:model-value="updateMark(learner.learner_id, { note: String($event ?? '') })"
                />
              </div>
            </li>
          </ul>

          <p
            v-if="visibleLearners.length === 0"
            class="text-center text-sm text-muted"
          >
            {{ t("attendance.register.noMatch") }}
          </p>

          <div
            v-if="editable"
            class="surface sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-default px-4 py-3"
          >
            <p class="text-sm text-muted">
              {{ t("attendance.register.progress", { marked: learners.length - counts.unmarked, total: learners.length }) }}
              <span
                v-if="dirty"
                class="ms-2 font-medium text-warning"
              >{{ t("attendance.register.unsaved") }}</span>
            </p>

            <div class="flex flex-wrap items-center gap-2">
              <UButton
                v-if="counts.unmarked > 0"
                :label="counts.unmarked === learners.length
                  ? t('attendance.register.allPresent')
                  : t('attendance.register.restPresent')"
                icon="i-lucide-check-check"
                color="neutral"
                variant="outline"
                @click="markRestPresent"
              />

              <UButton
                v-if="!submitted"
                :label="t('attendance.register.saveDraft')"
                color="neutral"
                variant="outline"
                :loading="saving && !pendingSubmit"
                :disabled="saving || !dirty"
                @click="pendingSubmit = false; requestSave(false)"
              />

              <UButton
                v-if="!submitted"
                :label="t('attendance.register.submit')"
                icon="i-lucide-send"
                :loading="saving && pendingSubmit"
                :disabled="saving || counts.unmarked > 0"
                @click="pendingSubmit = true; requestSave(true)"
              />

              <UButton
                v-else
                :label="t('attendance.register.saveChanges')"
                icon="i-lucide-save"
                :loading="saving"
                :disabled="saving || !dirty"
                @click="requestSave(false)"
              />
            </div>
          </div>

          <UCollapsible
            v-if="register.corrections.length > 0"
            class="space-y-3"
          >
            <UButton
              :label="t('attendance.register.history', { count: register.corrections.length })"
              icon="i-lucide-history"
              trailing-icon="i-lucide-chevron-down"
              color="neutral"
              variant="ghost"
            />

            <template #content>
              <ul class="surface divide-y divide-default rounded-xl text-sm">
                <li
                  v-for="(correction, index) in register.corrections"
                  :key="index"
                  class="space-y-1 px-4 py-3"
                >
                  <p class="text-highlighted">
                    {{ learnerDisplayName(learners.find(item => item.learner_id === correction.learner_id) ?? { first_name: '—', last_name: '' }) }}:
                    {{ t(`attendance.statuses.${correction.from_status}`) }} → {{ t(`attendance.statuses.${correction.to_status}`) }}
                  </p>

                  <p class="text-muted">
                    {{ correction.reason }} · {{ formatRelativeTime(correction.corrected_at, locale) }}
                  </p>
                </li>
              </ul>
            </template>
          </UCollapsible>
        </template>
      </div>
    </div>

    <OfflineConflictDialog
      v-if="queued?.state === 'conflict' && register"
      v-model:open="choosing"
      :change="queued"
      :name="`${register.class_name} · ${formatDay(register.date, locale)}`"
    />

    <UModal
      v-model:open="correctionOpen"
      :title="t('attendance.register.correction.title')"
      :description="t('attendance.register.correction.description', { count: changedStatuses }, changedStatuses)"
    >
      <template #body>
        <UForm
          :state="{ correctionReason }"
          class="space-y-4"
          @submit="confirmCorrection"
        >
          <UFormField
            :label="t('attendance.register.correction.reason')"
            name="correctionReason"
            required
          >
            <UTextarea
              v-model="correctionReason"
              :placeholder="t('placeholders.correctionReason')"
              :rows="3"
              :maxlength="300"
              autofocus
              class="w-full"
            />
          </UFormField>

          <div class="flex justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="correctionOpen = false"
            />

            <UButton
              type="submit"
              :label="t('attendance.register.correction.confirm')"
              :loading="saving"
              :disabled="!correctionReason.trim()"
            />
          </div>
        </UForm>
      </template>
    </UModal>
  </div>
</template>
