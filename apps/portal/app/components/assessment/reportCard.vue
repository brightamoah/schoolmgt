<script lang="ts" setup>
import type { Institution, ReportCard } from "@athena/contracts";

const { card, institution } = defineProps<{
  card: ReportCard;
  institution: Institution;
}>();

const { t, locale } = useI18n();
const terms = useAcademicTerms(() => institution);
const { isMobile } = useScreen();

const facts = computed(() => [
  {
    key: "learner",
    label: t("assessment.report.learner"),
    value: learnerFullName(card.learner),
  },
  {
    key: "admission",
    label: t("assessment.report.admissionNumber"),
    value: card.learner.admission_number,
  },
  { key: "class", label: terms.value.class, value: card.class?.name ?? "—" },
  {
    key: "term",
    label: t("assessment.report.term"),
    value: [card.period?.name, card.year?.name].filter(Boolean).join(" · ") || "—",
  },
]);

const summary = computed(() => [
  {
    key: "total",
    label: t("assessment.report.total"),
    value: formatScore(card.total, locale.value),
  },
  {
    key: "average",
    label: t("assessment.report.average"),
    value: formatScore(card.average, locale.value),
  },
  ...(card.show_positions
    ? [
        {
          key: "position",
          label: t("assessment.report.position"),
          value: card.position === null
            ? "—"
            : t("assessment.report.positionOf", { position: card.position, total: card.class_size }),
        },
      ]
    : []),
  {
    key: "attendance",
    label: t("assessment.report.attendance"),
    value: card.attendance
      ? t("assessment.report.attendanceValue", { attended: card.attendance.attended, total: card.attendance.counted })
      : "—",
  },
]);

const remarkRows = computed(() => [
  {
    key: "conduct",
    label: t("assessment.report.conduct"),
    value: card.remarks.conduct,
  },
  {
    key: "interest",
    label: t("assessment.report.interest"),
    value: card.remarks.interest,
  },
  {
    key: "class",
    label: t("assessment.report.classTeacherRemark"),
    value: card.remarks.class_teacher_remark,
  },
  {
    key: "head",
    label: t("assessment.report.headTeacherRemark"),
    value: card.remarks.head_teacher_remark,
  },
]);
</script>

<template>
  <article class="report-card surface space-y-6 rounded-xl bg-default p-4 sm:space-y-8 sm:p-8">
    <header class="flex flex-wrap items-start justify-between gap-4 border-b border-default pb-6">
      <div class="space-y-1">
        <p class="text-sm font-medium text-primary">
          {{ t("assessment.report.heading") }}
        </p>

        <h2 class="text-2xl font-semibold tracking-tight text-highlighted">
          {{ institution.name }}
        </h2>

        <p
          v-if="institution.phone || institution.email"
          class="text-sm text-muted"
        >
          {{ [institution.phone, institution.email].filter(Boolean).join(" · ") }}
        </p>
      </div>

      <UBadge
        v-if="card.status === 'draft'"
        :label="t('assessment.report.draft')"
        color="warning"
        variant="subtle"
      />
    </header>

    <dl class="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <div
        v-for="fact in facts"
        :key="fact.key"
        class="space-y-0.5"
      >
        <dt class="text-sm text-muted">
          {{ fact.label }}
        </dt>

        <dd class="font-medium text-highlighted">
          {{ fact.value }}
        </dd>
      </div>
    </dl>

    <!-- Mobile subject cards (screen only; desktop and print use the full table) -->
    <ul
      v-if="isMobile"
      class="divide-y divide-default rounded-lg border border-default print:hidden"
    >
      <li
        v-for="subject in card.subjects"
        :key="subject.course_id"
        class="space-y-2 p-3.5"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="font-medium text-highlighted">
              {{ subject.name }}
            </p>

            <p
              v-if="subject.remark"
              class="text-xs text-muted"
            >
              {{ subject.remark }}
            </p>
          </div>

          <div class="flex shrink-0 items-baseline gap-2 tabular-nums">
            <span class="text-base font-semibold text-highlighted">
              {{ formatScore(subject.total, locale) }}
            </span>

            <span
              class="text-sm font-semibold"
              :class="gradeTextClass(subject.is_pass)"
            >
              {{ subject.grade ?? "—" }}
            </span>
          </div>
        </div>

        <dl class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <div
            v-for="component in card.components"
            :key="component.id"
            class="flex items-center gap-1"
          >
            <dt>{{ component.name }}:</dt>

            <dd class="font-medium text-default tabular-nums">
              {{ formatScore(subject.components.find(item => item.component_id === component.id)?.score, locale) }}
            </dd>
          </div>

          <div class="flex items-center gap-1">
            <dt>{{ t("assessment.report.classAverage") }}:</dt>

            <dd class="tabular-nums">
              {{ formatScore(subject.class_average, locale) }}
            </dd>
          </div>

          <div
            v-if="card.show_positions && subject.position !== null"
            class="flex items-center gap-1"
          >
            <dt>{{ t("assessment.report.position") }}:</dt>

            <dd class="font-medium text-default tabular-nums">
              {{ subject.position }}
            </dd>
          </div>
        </dl>
      </li>
    </ul>

    <div
      class="overflow-x-auto"
      :class="isMobile ? 'hidden print:block' : ''"
    >
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-default text-start text-muted">
            <th class="py-2 pe-3 text-start font-medium">
              {{ terms.course }}
            </th>

            <th
              v-for="component in card.components"
              :key="component.id"
              class="px-3 py-2 text-end font-medium"
            >
              {{ component.name }} ({{ component.weight }})
            </th>

            <th class="px-3 py-2 text-end font-medium">
              {{ t("assessment.report.total") }}
            </th>

            <th class="px-3 py-2 text-end font-medium">
              {{ t("assessment.report.classAverage") }}
            </th>

            <th
              v-if="card.show_positions"
              class="px-3 py-2 text-end font-medium"
            >
              {{ t("assessment.report.position") }}
            </th>

            <th class="px-3 py-2 text-center font-medium">
              {{ t("assessment.report.grade") }}
            </th>

            <th class="py-2 ps-3 text-start font-medium">
              {{ t("assessment.report.remark") }}
            </th>
          </tr>
        </thead>

        <tbody class="divide-y divide-default">
          <tr
            v-for="subject in card.subjects"
            :key="subject.course_id"
          >
            <td class="py-2 pe-3 font-medium text-highlighted">
              {{ subject.name }}
            </td>

            <td
              v-for="component in card.components"
              :key="component.id"
              class="px-3 py-2 text-end tabular-nums"
            >
              {{ formatScore(subject.components.find(item => item.component_id === component.id)?.score, locale) }}
            </td>

            <td class="px-3 py-2 text-end font-semibold text-highlighted tabular-nums">
              {{ formatScore(subject.total, locale) }}
            </td>

            <td class="px-3 py-2 text-end text-muted tabular-nums">
              {{ formatScore(subject.class_average, locale) }}
            </td>

            <td
              v-if="card.show_positions"
              class="px-3 py-2 text-end tabular-nums"
            >
              {{ subject.position ?? "—" }}
            </td>

            <td
              class="px-3 py-2 text-center font-semibold"
              :class="gradeTextClass(subject.is_pass)"
            >
              {{ subject.grade ?? "—" }}
            </td>

            <td class="py-2 ps-3 text-muted">
              {{ subject.remark ?? "" }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <dl class="grid grid-cols-2 gap-4 border-y border-default py-4 sm:grid-cols-4 sm:py-5">
      <div
        v-for="item in summary"
        :key="item.key"
        class="space-y-0.5"
      >
        <dt class="text-sm text-muted">
          {{ item.label }}
        </dt>

        <dd class="text-lg font-semibold text-highlighted tabular-nums">
          {{ item.value }}
        </dd>
      </div>
    </dl>

    <dl class="grid gap-5 sm:grid-cols-2">
      <div
        v-for="row in remarkRows"
        :key="row.key"
        class="space-y-1"
      >
        <dt class="text-sm text-muted">
          {{ row.label }}
        </dt>

        <dd class="min-h-6 whitespace-pre-line text-highlighted">
          {{ row.value || "—" }}
        </dd>
      </div>
    </dl>

    <footer class="flex flex-wrap items-end justify-between gap-6 text-sm">
      <p class="text-muted">
        <template v-if="card.next_term_begins">
          {{ t("assessment.report.nextTerm") }}
          <span class="font-medium text-highlighted">{{ formatDay(card.next_term_begins, locale) }}</span>
        </template>
      </p>

      <div
        v-if="card.scheme"
        class="space-y-1"
      >
        <p class="text-muted">
          {{ t("assessment.report.key", { scheme: card.scheme.name }) }}
        </p>

        <p class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-toned">
          <span
            v-for="band in card.scheme.bands"
            :key="band.grade"
          >
            <span class="font-semibold">{{ band.grade }}</span> {{ formatScore(band.min_score, locale, 2) }}–{{ formatScore(band.max_score, locale, 2) }}
          </span>
        </p>
      </div>
    </footer>
  </article>
</template>

<style>
/* Print only the report card: the dashboard chrome, tabs and buttons stay on screen. */
@media print {
  body:has(.report-card):not(:has(.report-sheets)) * {
    visibility: hidden;
  }

  .report-card,
  .report-card * {
    visibility: visible !important;
  }

  .report-card {
    position: absolute;
    inset: 0 auto auto 0;
  }

  /* A whole class: each learner starts on a new sheet. */
  .report-sheets .report-card {
    position: static;
  }

  .report-sheets .report-card:not(:last-child) {
    break-after: page;
  }

  .report-card {
    width: 100%;
    box-shadow: none;
    border: 0;
    padding: 0;
  }

  @page {
    margin: 14mm;
  }
}
</style>
