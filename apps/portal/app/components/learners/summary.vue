<script lang="ts" setup>
import type { Institution, Learner, LearnerAccount, LearnerAttendance, ReportCard } from "@athena/contracts";

/** Beside a learner's details: the main fact of each tab. It reads the same data as the tabs, so opening one is instant. */
const { learner, institution, assessment } = defineProps<{
  learner: Learner;
  institution: Institution;
  /** Whether this person may see results. */
  assessment: boolean;
}>();

const emit = defineEmits<{ open: [tab: string] }>();

const { t, locale } = useI18n();
const { can } = usePermissions();
const money = useMoney(() => institution.currency);
const { uses } = useModules();
const fees = computed<boolean>(() => can("finance.view") && uses("fees"));
const school = { institution_id: institution.id };

const { data: attendanceData, status: attendanceStatus, error: attendanceError } = useCachedFetch<{ data: LearnerAttendance }>(
  () => `/api/learners/${learner.id}/attendance`,
  {
    key: () => `learner-attendance-${learner.id}`,
    query: school,
  },
);
const { data: reportData, status: reportStatus, error: reportError } = useCachedFetch<{ data: ReportCard }>(
  () => `/api/learners/${learner.id}/report`,
  {
    key: () => `learner-report-${learner.id}`,
    query: school,
    immediate: assessment,
  },
);
const { data: accountData, status: accountStatus, error: accountError } = useCachedFetch<{ data: LearnerAccount }>(
  () => `/api/fees/accounts/${learner.id}`,
  {
    key: () => `fees-account-${learner.id}`,
    query: school,
    immediate: fees.value,
  },
);

const totals = computed(() => attendanceData.value?.data.totals ?? null);
const report = computed<ReportCard | null>(() => {
  const card = reportData.value?.data;
  return card?.status === "published" && card.subjects.length > 0
    ? card
    : null;
});
const account = computed<LearnerAccount | null>(() => accountData.value?.data ?? null);

const cards = computed(() => [
  {
    key: "attendance",
    icon: "i-lucide-calendar-check",
    label: t("learners.profile.tabs.attendance"),
    loading: attendanceStatus.value === "pending" && !attendanceData.value,
    failed: Boolean(attendanceError.value),
    value: totals.value?.rate === null || totals.value?.rate === undefined
      ? "—"
      : `${new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(totals.value.rate)}%`,
    tone: "text-highlighted",
    note: totals.value?.counted
      ? t("learners.summary.absent", { absent: totals.value.unauthorised + totals.value.authorised, late: totals.value.counts.late })
      : t("attendance.learner.counted", 0),
  },
  ...(assessment
    ? [
        {
          key: "assessment",
          icon: "i-lucide-clipboard-list",
          label: t("learners.summary.results"),
          loading: reportStatus.value === "pending" && !reportData.value,
          failed: Boolean(reportError.value),
          value: report.value
            ? formatScore(report.value.average, locale.value)
            : "—",
          tone: "text-highlighted",
          note: report.value
            ? t("learners.summary.passed", { passed: report.value.passed, total: report.value.subjects.length, term: report.value.period?.name ?? "" })
            : t("assessment.learner.none"),
        },
      ]
    : []),
  ...(fees.value
    ? [
        {
          key: "fees",
          icon: "i-lucide-wallet",
          label: t("fees.account.owed"),
          loading: accountStatus.value === "pending" && !accountData.value,
          failed: Boolean(accountError.value),
          value: account.value
            ? money(account.value.owed_minor)
            : "—",
          tone: account.value?.owed_minor
            ? "text-error"
            : "text-success",
          note: account.value
            ? account.value.overdue_minor > 0
              ? t("learners.summary.overdue", {
                  amount: money(account.value.overdue_minor),
                })
              : t("learners.summary.paid", {
                  paid: money(account.value.paid_minor),
                  billed: money(account.value.billed_minor),
                })
            : "",
        },
      ]
    : []),
]);
</script>

<template>
  <aside
    :aria-label="t('learners.summary.title')"
    class="surface divide-y divide-default overflow-hidden"
  >
    <section
      v-for="card in cards"
      :key="card.key"
      class="space-y-1 p-5"
    >
      <div class="flex items-center justify-between gap-3">
        <h3 class="flex min-w-0 items-center gap-2 text-sm font-semibold text-highlighted">
          <UIcon
            :name="card.icon"
            class="size-5 shrink-0 text-primary"
          />

          <span class="truncate">{{ card.label }}</span>
        </h3>

        <UButton
          :label="t('learners.summary.open')"
          :aria-label="`${t('learners.summary.open')}: ${card.label}`"
          color="neutral"
          variant="link"
          size="sm"
          trailing-icon="i-lucide-chevron-right"
          class="-me-2.5"
          @click="emit('open', card.key)"
        />
      </div>

      <template v-if="card.loading">
        <USkeleton class="h-8 w-28" />

        <USkeleton class="h-4 w-40" />
      </template>

      <p
        v-else-if="card.failed"
        class="text-sm text-muted"
      >
        {{ t("learners.summary.failed") }}
      </p>

      <template v-else>
        <p
          class="text-2xl font-semibold tracking-tight tabular-nums"
          :class="card.tone"
        >
          {{ card.value }}
        </p>

        <p class="text-sm text-muted">
          {{ card.note }}
        </p>
      </template>
    </section>

    <section class="space-y-3 p-5">
      <div class="flex items-center justify-between gap-3">
        <h3 class="flex items-center gap-2 text-sm font-semibold text-highlighted">
          <UIcon
            name="i-lucide-users"
            class="size-5 text-primary"
          />
          {{ t("learners.profile.tabs.guardians") }}
        </h3>

        <UButton
          :label="t('learners.summary.open')"
          :aria-label="`${t('learners.summary.open')}: ${t('learners.profile.tabs.guardians')}`"
          color="neutral"
          variant="link"
          size="sm"
          trailing-icon="i-lucide-chevron-right"
          class="-me-2.5"
          @click="emit('open', 'guardians')"
        />
      </div>

      <p
        v-if="learner.guardians.length === 0"
        class="text-sm text-muted"
      >
        {{ t("learners.guardian.none.title") }}
      </p>

      <ul
        v-else
        class="space-y-3"
      >
        <li
          v-for="link in learner.guardians.slice(0, 3)"
          :key="link.guardian.id"
          class="flex items-center gap-3 text-sm"
        >
          <UAvatar
            v-bind="personAvatar(link.guardian.id, `${link.guardian.first_name} ${link.guardian.last_name}`)"
            size="md"
          />

          <div class="min-w-0">
            <p class="truncate font-medium text-highlighted">
              {{ link.guardian.first_name }} {{ link.guardian.last_name }}
            </p>

            <p class="flex flex-wrap gap-x-2 text-muted">
              <span>{{ t(`learners.relationships.${link.relationship}`) }}</span>

              <ULink
                :href="`tel:${link.guardian.phone}`"
                class="tabular-nums"
              >
                {{ formatPhone(link.guardian.phone) }}
              </ULink>
            </p>
          </div>
        </li>
      </ul>
    </section>
  </aside>
</template>
