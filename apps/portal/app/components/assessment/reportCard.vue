<script lang="ts" setup>
import type { Institution, ReportCard } from "@athena/contracts";

const { card, institution } = defineProps<{
  card: ReportCard;
  institution: Institution;
}>();

const { t, locale } = useI18n();
const terms = useAcademicTerms(() => institution);
const { isMobile } = useScreen();
const { logoUrl } = useTenant();

const failedLogo = ref<string | null>(null);
const logo = computed<string | null>(() =>
  logoUrl.value && logoUrl.value !== failedLogo.value
    ? logoUrl.value
    : null,
);
const contact = computed<string[]>(() => schoolContactLines(institution));
const termLabel = computed<string>(() =>
  [card.period?.name, card.year?.name].filter(Boolean).join(" · ") || "—",
);

const facts = computed(() => [
  {
    key: "learner",
    label: t("assessment.report.learner"),
    value: learnerFullName(card.learner),
    tabular: false,
  },
  {
    key: "admission",
    label: t("assessment.report.admissionNumber"),
    value: card.learner.admission_number,
    tabular: true,
  },
  {
    key: "class",
    label: terms.value.class,
    value: card.class?.name ?? "—",
    tabular: false,
  },
  {
    key: "term",
    label: t("assessment.report.term"),
    value: termLabel.value,
    tabular: false,
  },
]);

const summary = computed(() => [
  {
    key: "total",
    label: t("assessment.report.total"),
    value: formatScore(card.total, locale.value),
    accent: false,
  },
  {
    key: "average",
    label: t("assessment.report.average"),
    value: formatScore(card.average, locale.value),
    accent: true,
  },
  ...(card.show_positions
    ? [
        {
          key: "position",
          label: t("assessment.report.position"),
          value: card.position === null
            ? "—"
            : t("assessment.report.positionOf", { position: card.position, total: card.class_size }),
          accent: false,
        },
      ]
    : []),
  {
    key: "attendance",
    label: t("assessment.report.attendance"),
    value: card.attendance
      ? t("assessment.report.attendanceValue", { attended: card.attendance.attended, total: card.attendance.counted })
      : "—",
    accent: false,
  },
]);

const traits = computed(() => [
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
]);

const teacherRemarks = computed(() => [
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

function gradeBadgeClass(isPass: boolean | null): string {
  if (isPass === true) return "bg-success/12 text-success";
  if (isPass === false) return "bg-error/12 text-error";
  return "bg-muted text-default";
}
</script>

<template>
  <article class="report-card surface overflow-hidden rounded-xl bg-default text-default">
    <div
      class="h-1.5 bg-primary"
      aria-hidden="true"
    />

    <div class="space-y-6 p-4 sm:p-8">
      <header class="flex flex-col gap-4 border-b border-default pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div class="flex min-w-0 items-center gap-4">
          <img
            v-if="logo"
            :src="logo"
            :alt="institution.name"
            class="max-h-14 max-w-24 shrink-0 object-contain"
            @error="failedLogo = logoUrl"
          >

          <div class="min-w-0 space-y-0.5">
            <h2 class="text-xl font-bold tracking-tight text-highlighted sm:text-2xl">
              {{ institution.name }}
            </h2>

            <p
              v-for="line in contact"
              :key="line"
              class="text-xs text-muted"
            >
              {{ line }}
            </p>
          </div>
        </div>

        <div class="flex shrink-0 flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-end">
          <div class="space-y-0.5 sm:text-end">
            <p class="text-xs font-semibold uppercase tracking-wider text-primary">
              {{ t("assessment.report.heading") }}
            </p>

            <p class="text-sm font-semibold text-highlighted">
              {{ termLabel }}
            </p>
          </div>

          <UBadge
            v-if="card.status === 'draft'"
            :label="t('assessment.report.draft')"
            color="warning"
            variant="subtle"
            size="sm"
          />
        </div>
      </header>

      <dl class="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-default bg-muted/30 p-4 sm:grid-cols-4">
        <div
          v-for="fact in facts"
          :key="fact.key"
          class="min-w-0 space-y-0.5"
        >
          <dt class="text-[11px] font-medium uppercase tracking-wider text-muted">
            {{ fact.label }}
          </dt>

          <dd
            class="truncate text-sm font-semibold text-highlighted"
            :class="fact.tabular ? 'tabular-nums' : ''"
          >
            {{ fact.value }}
          </dd>
        </div>
      </dl>

      <dl
        class="grid grid-cols-2 gap-3"
        :class="summary.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'"
      >
        <div
          v-for="item in summary"
          :key="item.key"
          class="rounded-lg border border-default bg-default px-3.5 py-3"
        >
          <dt class="text-[11px] font-medium uppercase tracking-wider text-muted">
            {{ item.label }}
          </dt>

          <dd
            class="mt-1 text-lg font-semibold tracking-tight tabular-nums sm:text-xl"
            :class="item.accent ? 'text-primary' : 'text-highlighted'"
          >
            {{ item.value }}
          </dd>
        </div>
      </dl>

      <!-- Mobile subject cards (screen only; desktop and print use the full table) -->
      <ul
        v-if="isMobile"
        class="divide-y divide-default overflow-hidden rounded-lg border border-default print:hidden"
      >
        <li
          v-for="subject in card.subjects"
          :key="subject.course_id"
          class="space-y-2.5 p-3.5"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="font-semibold text-highlighted">
                {{ subject.name }}
              </p>

              <p
                v-if="subject.remark"
                class="text-xs text-muted"
              >
                {{ subject.remark }}
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-2 tabular-nums">
              <span class="text-base font-semibold text-highlighted">
                {{ formatScore(subject.total, locale) }}
              </span>

              <span
                class="inline-flex min-w-7 justify-center rounded-md px-1.5 py-0.5 text-xs font-semibold"
                :class="gradeBadgeClass(subject.is_pass)"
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
        class="overflow-x-auto rounded-lg border border-default"
        :class="isMobile ? 'hidden print:block' : ''"
      >
        <table class="w-full border-collapse text-sm">
          <thead>
            <tr class="border-b border-default bg-muted/50 text-xs uppercase tracking-wider text-muted">
              <th class="px-3.5 py-2.5 text-start font-semibold">
                {{ terms.course }}
              </th>

              <th
                v-for="component in card.components"
                :key="component.id"
                class="px-3 py-2.5 text-end font-semibold"
              >
                {{ component.name }} ({{ component.weight }})
              </th>

              <th class="bg-muted/70 px-3 py-2.5 text-end font-semibold text-highlighted">
                {{ t("assessment.report.total") }}
              </th>

              <th class="px-3 py-2.5 text-end font-semibold">
                {{ t("assessment.report.classAverage") }}
              </th>

              <th
                v-if="card.show_positions"
                class="px-3 py-2.5 text-end font-semibold"
              >
                {{ t("assessment.report.position") }}
              </th>

              <th class="px-3 py-2.5 text-center font-semibold">
                {{ t("assessment.report.grade") }}
              </th>

              <th class="px-3.5 py-2.5 text-start font-semibold">
                {{ t("assessment.report.remark") }}
              </th>
            </tr>
          </thead>

          <tbody class="divide-y divide-default">
            <tr
              v-for="subject in card.subjects"
              :key="subject.course_id"
              class="even:bg-muted/15"
            >
              <td class="px-3.5 py-2.5 font-medium text-highlighted">
                {{ subject.name }}
              </td>

              <td
                v-for="component in card.components"
                :key="component.id"
                class="px-3 py-2.5 text-end tabular-nums text-default"
              >
                {{ formatScore(subject.components.find(item => item.component_id === component.id)?.score, locale) }}
              </td>

              <td class="bg-muted/20 px-3 py-2.5 text-end font-semibold text-highlighted tabular-nums">
                {{ formatScore(subject.total, locale) }}
              </td>

              <td class="px-3 py-2.5 text-end text-muted tabular-nums">
                {{ formatScore(subject.class_average, locale) }}
              </td>

              <td
                v-if="card.show_positions"
                class="px-3 py-2.5 text-end tabular-nums text-default"
              >
                {{ subject.position ?? "—" }}
              </td>

              <td class="px-3 py-2.5 text-center">
                <span
                  class="inline-flex min-w-8 justify-center rounded-md px-2 py-0.5 text-xs font-semibold"
                  :class="gradeBadgeClass(subject.is_pass)"
                >
                  {{ subject.grade ?? "—" }}
                </span>
              </td>

              <td class="px-3.5 py-2.5 text-muted">
                {{ subject.remark ?? "" }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section class="space-y-3">
        <dl class="grid gap-3 sm:grid-cols-2">
          <div
            v-for="trait in traits"
            :key="trait.key"
            class="flex items-baseline justify-between gap-4 rounded-lg border border-default bg-muted/20 px-4 py-2.5 text-sm"
          >
            <dt class="shrink-0 text-xs font-medium uppercase tracking-wider text-muted">
              {{ trait.label }}
            </dt>

            <dd class="text-end font-medium text-highlighted">
              {{ trait.value || "—" }}
            </dd>
          </div>
        </dl>

        <dl class="grid gap-3 sm:grid-cols-2">
          <div
            v-for="row in teacherRemarks"
            :key="row.key"
            class="flex flex-col justify-between gap-3 rounded-lg border border-default bg-default p-4 text-sm"
          >
            <div class="space-y-1">
              <dt class="text-xs font-medium uppercase tracking-wider text-muted">
                {{ row.label }}
              </dt>

              <dd class="min-h-8 whitespace-pre-line leading-relaxed text-highlighted">
                {{ row.value || "—" }}
              </dd>
            </div>

            <div class="hidden border-t border-dashed border-default pt-1.5 text-[11px] text-dimmed print:block">
              {{ t("assessment.report.signature") }}
            </div>
          </div>
        </dl>
      </section>

      <footer class="flex flex-col gap-4 border-t border-default pt-4 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          v-if="card.next_term_begins"
          class="inline-flex items-center gap-2 text-muted"
        >
          <UIcon
            name="i-lucide-calendar"
            class="size-4 shrink-0 text-primary"
          />

          <span>
            {{ t("assessment.report.nextTerm") }}:
            <span class="font-semibold text-highlighted tabular-nums">{{ formatDay(card.next_term_begins, locale) }}</span>
          </span>
        </div>

        <div
          v-if="card.scheme"
          class="space-y-1.5 sm:text-end"
        >
          <p class="font-medium text-muted">
            {{ t("assessment.report.key", { scheme: card.scheme.name }) }}
          </p>

          <div class="flex flex-wrap gap-1.5 sm:justify-end">
            <span
              v-for="band in card.scheme.bands"
              :key="band.grade"
              class="inline-flex items-center gap-1 rounded-md border border-default bg-muted/30 px-2 py-0.5 tabular-nums text-toned"
            >
              <span class="font-semibold text-highlighted">{{ band.grade }}</span>

              <span>{{ formatScore(band.min_score, locale, 2) }}–{{ formatScore(band.max_score, locale, 2) }}</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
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
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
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
  }

  @page {
    margin: 12mm;
  }
}
</style>
