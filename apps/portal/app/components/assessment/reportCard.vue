<script lang="ts" setup>
import type { Institution, ReportCard, ReportCardDesign, ReportCardSectionId } from "@athena/contracts";
import { normalizeReportCardDesign } from "@athena/contracts";

const {
  card,
  institution,
  design: designOverride = null,
  family = false,
  preview = false,
} = defineProps<{
  card: ReportCard;
  institution: Institution;
  /** Overrides `card.design` for live preview in the report card designer. */
  design?: ReportCardDesign | null;
  /** Uses the family photo endpoint when guardians/learners view the report card. */
  family?: boolean;
  /** Disables mobile card collapse so the live designer preview always shows the printed sheet. */
  preview?: boolean;
}>();

const { t, locale } = useI18n();
const terms = useAcademicTerms(() => institution);
const { isMobile } = useScreen();
const { logoUrl, primaryColor } = useTenant();

const resolved = computed<ReportCardDesign>(() =>
  normalizeReportCardDesign(designOverride ?? card.design),
);

const accent = computed<string>(() => resolved.value.accent_color ?? primarySwatch(primaryColor.value));
const secondary = computed<string>(() => resolved.value.secondary_color ?? "#b78828");
const darkOnAccent = computed<boolean>(() => needsDarkText(accent.value));
const headerFg = computed<string>(() => darkOnAccent.value ? "#111827" : "#ffffff");
const headerMuted = computed<string>(() => darkOnAccent.value ? "rgba(17, 24, 39, 0.72)" : "rgba(255, 255, 255, 0.8)");

const isSerifTitle = computed<boolean>(() =>
  resolved.value.template === "royal" || resolved.value.template === "classic",
);
const isBoxedBio = computed<boolean>(() =>
  resolved.value.table_style === "boxed" || resolved.value.header_style === "formal_bar",
);
const isFormal = computed<boolean>(() => resolved.value.header_style === "formal_bar");

const failedLogo = ref<string | null>(null);
const logo = computed<string | null>(() =>
  resolved.value.show_logo && logoUrl.value && logoUrl.value !== failedLogo.value
    ? logoUrl.value
    : null,
);

const failedPhoto = ref<string | null>(null);
const photoUrl = computed<string | null>(() => {
  if (!resolved.value.show_photo || !card.learner.photo_version) return null;
  const url = learnerPhotoUrl(card.learner.id, card.learner.photo_version, family);
  return url && url !== failedPhoto.value
    ? url
    : null;
});

const contact = computed<string[]>(() =>
  resolved.value.show_contact
    ? schoolContactLines(institution)
    : [],
);

const heading = computed<string>(() =>
  resolved.value.heading || t("assessment.report.heading"),
);

const learnerName = computed<string>(() => learnerFullName(card.learner));
const learnerInitials = computed<string>(() => generateInitials(learnerName.value));

const visibleSections = computed<ReportCardSectionId[]>(() =>
  resolved.value.sections.filter(item => item.visible).map(item => item.id),
);

const useMobileCards = computed<boolean>(() => isMobile.value && !preview);

const bioRows = computed(() => {
  const left = [
    {
      label: t("assessment.report.learner"),
      value: learnerName.value,
      accent: false,
    },
    { label: terms.value.class, value: card.class?.name ?? "—", accent: false },
    {
      label: t("assessment.report.admissionNumber"),
      value: card.learner.admission_number,
      accent: true,
    },
    {
      label: t("assessment.report.vacationDate"),
      value: card.period_ends_on
        ? formatDay(card.period_ends_on, locale.value)
        : "—",
      accent: false,
    },
    ...(card.show_positions
      ? [
          {
            label: t("assessment.report.positionInClass"),
            value: card.position !== null
              ? formatOrdinal(card.position, locale.value)
              : "—",
            accent: true,
          },
        ]
      : card.learner.sex
        ? [
            {
              label: t("learners.form.sex"),
              value: t(`learners.sex.${card.learner.sex}`),
              accent: false,
            },
          ]
        : []),
  ];

  const right = [
    {
      label: t("assessment.report.academicYear"),
      value: card.year?.name ?? "—",
      accent: false,
    },
    {
      label: t("assessment.report.term"),
      value: card.period?.name ?? "—",
      accent: false,
    },
    {
      label: t("assessment.report.numberOnRoll"),
      value: card.class_size > 0
        ? String(card.class_size)
        : "—",
      accent: false,
    },
    {
      label: t("assessment.report.reopeningDate"),
      value: card.next_term_begins
        ? formatDay(card.next_term_begins, locale.value)
        : "—",
      accent: false,
    },
    ...(card.published_at
      ? [
          {
            label: t("assessment.report.dateIssued"),
            value: formatDate(card.published_at, locale.value),
            accent: false,
          },
        ]
      : []),
  ];

  const rows = Math.max(left.length, right.length);
  return Array.from({ length: rows }, (_, i) => ({
    left: left[i] ?? { label: "", value: "", accent: false },
    right: right[i] ?? { label: "", value: "", accent: false },
  }));
});

const maxPossibleTotal = computed<number>(() => card.subjects.length * 100);
const overallPass = computed<boolean | null>(() => {
  const graded = card.subjects.filter(item => item.is_pass !== null);
  if (graded.length === 0) return null;
  return card.passed >= Math.ceil(graded.length / 2);
});

const chartColors = computed(() => {
  switch (resolved.value.template) {
    case "classic":
      return { primary: secondary.value, secondary: "#4d7c66", topper: accent.value };
    case "minimal":
      return { primary: "#65a30d", secondary: secondary.value, topper: accent.value };
    case "executive":
      return { primary: "#e11d48", secondary: "#0284c7", topper: "#059669" };
    default:
      return { primary: accent.value, secondary: secondary.value, topper: "#1e1b4b" };
  }
});

const sheetStyle = computed(() => ({
  "--rc-accent": accent.value,
  "--rc-secondary": secondary.value,
  "--rc-stripe": `color-mix(in srgb, ${accent.value} 9%, #ffffff)`,
  "--rc-header-fg": headerFg.value,
  "--rc-header-muted": headerMuted.value,
}));
</script>

<template>
  <article
    class="report-card light relative overflow-hidden rounded-lg bg-default text-default ring ring-default"
    :data-alternating-rows="resolved.alternating_rows ? 'true' : undefined"
    :style="sheetStyle"
  >
    <!-- ── HEADER STYLE 1: ROYAL BANNER ─────────────────────────────────────── -->
    <template v-if="resolved.header_style === 'banner'">
      <header
        class="relative flex items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5"
        :style="{ backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }"
      >
        <div class="flex min-w-0 items-center gap-4">
          <div
            v-if="logo"
            class="flex size-16 shrink-0 items-center justify-center rounded-md bg-default p-1.5 shadow-xs sm:size-18"
          >
            <img
              :src="logo"
              :alt="institution.name"
              class="max-h-full max-w-full object-contain"
              @error="failedLogo = logoUrl"
            >
          </div>

          <div class="min-w-0 space-y-0.5">
            <h2
              class="text-lg font-bold uppercase tracking-wide sm:text-2xl"
              :class="isSerifTitle ? 'font-serif' : ''"
            >
              {{ institution.name }}
            </h2>

            <p
              v-for="line in contact"
              :key="line"
              class="text-[11px]"
              :style="{ color: 'var(--rc-header-muted)' }"
            >
              {{ line }}
            </p>

            <p
              class="pt-1 text-xs font-semibold uppercase tracking-[0.2em]"
              :style="{ color: 'var(--rc-secondary)' }"
            >
              {{ heading }}
            </p>
          </div>
        </div>

        <div
          v-if="resolved.show_photo"
          class="flex h-20 w-18 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-default p-0.5 shadow-xs sm:h-22 sm:w-20"
        >
          <img
            v-if="photoUrl"
            :src="photoUrl"
            :alt="learnerName"
            class="size-full object-cover"
            @error="failedPhoto = photoUrl"
          >

          <div
            v-else
            class="flex size-full items-center justify-center text-base font-bold text-ink-highlighted"
            :style="{ backgroundColor: generateColor(card.learner.id) }"
          >
            {{ learnerInitials }}
          </div>
        </div>
      </header>

      <div
        class="h-1"
        :style="{ backgroundColor: 'var(--rc-secondary)' }"
        aria-hidden="true"
      />
    </template>

    <!-- ── HEADER STYLE 2: CENTERED CREST (CLASSIC / MINIMAL) ───────────────── -->
    <template v-else-if="resolved.header_style === 'centered'">
      <header class="relative px-5 pt-6 pb-4 sm:px-7">
        <div
          v-if="resolved.show_photo"
          class="mb-3 flex justify-end sm:absolute sm:top-5 sm:right-7 sm:mb-0"
        >
          <div class="flex h-20 w-18 items-center justify-center overflow-hidden rounded-sm border border-default bg-muted/30 p-0.5 sm:h-22 sm:w-20">
            <img
              v-if="photoUrl"
              :src="photoUrl"
              :alt="learnerName"
              class="size-full object-cover"
              @error="failedPhoto = photoUrl"
            >

            <div
              v-else
              class="flex size-full items-center justify-center text-base font-bold text-ink-highlighted"
              :style="{ backgroundColor: generateColor(card.learner.id) }"
            >
              {{ learnerInitials }}
            </div>
          </div>
        </div>

        <div class="mx-auto flex max-w-xl flex-col items-center space-y-1 text-center">
          <img
            v-if="logo"
            :src="logo"
            :alt="institution.name"
            class="mb-1 max-h-14 max-w-28 object-contain"
            @error="failedLogo = logoUrl"
          >

          <h2
            class="text-lg font-bold uppercase tracking-wider sm:text-2xl"
            :class="isSerifTitle ? 'font-serif' : ''"
            :style="{ color: 'var(--rc-accent)' }"
          >
            {{ institution.name }}
          </h2>

          <p
            v-if="contact.length > 0"
            class="text-[11px] text-muted"
          >
            {{ contact.join(" · ") }}
          </p>

          <p
            class="pt-0.5 text-xs font-semibold uppercase tracking-[0.2em]"
            :style="{ color: 'var(--rc-secondary)' }"
          >
            {{ heading }}
          </p>
        </div>

        <div
          class="mt-4 h-0.5 w-full"
          :style="{ backgroundColor: resolved.template === 'minimal' ? 'var(--rc-accent)' : 'var(--rc-secondary)' }"
          aria-hidden="true"
        />
      </header>
    </template>

    <!-- ── HEADER STYLE 3: HORIZONTAL EXECUTIVE ─────────────────────────────── -->
    <template v-else-if="resolved.header_style === 'horizontal'">
      <div
        class="h-2"
        :style="{ backgroundColor: 'var(--rc-accent)' }"
        aria-hidden="true"
      />

      <header class="px-5 pt-5 pb-4 sm:px-7">
        <div class="flex items-center justify-between gap-4">
          <div class="flex min-w-0 items-center gap-4">
            <img
              v-if="logo"
              :src="logo"
              :alt="institution.name"
              class="max-h-16 max-w-24 shrink-0 object-contain"
              @error="failedLogo = logoUrl"
            >

            <div class="min-w-0 space-y-0.5">
              <h2
                class="text-lg font-bold uppercase tracking-wide sm:text-2xl"
                :style="{ color: 'var(--rc-accent)' }"
              >
                {{ institution.name }}
              </h2>

              <p
                v-for="line in contact"
                :key="line"
                class="text-[11px] text-muted"
              >
                {{ line }}
              </p>

              <p
                class="pt-1 text-xs font-semibold uppercase tracking-[0.2em]"
                :style="{ color: 'var(--rc-secondary)' }"
              >
                {{ heading }}
              </p>
            </div>
          </div>

          <div
            v-if="resolved.show_photo"
            class="flex h-20 w-18 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-default bg-muted/30 p-0.5 sm:h-22 sm:w-20"
          >
            <img
              v-if="photoUrl"
              :src="photoUrl"
              :alt="learnerName"
              class="size-full object-cover"
              @error="failedPhoto = photoUrl"
            >

            <div
              v-else
              class="flex size-full items-center justify-center text-base font-bold text-ink-highlighted"
              :style="{ backgroundColor: generateColor(card.learner.id) }"
            >
              {{ learnerInitials }}
            </div>
          </div>
        </div>

        <div
          class="mt-4 h-0.5 w-full"
          :style="{ backgroundColor: 'var(--rc-secondary)' }"
          aria-hidden="true"
        />
      </header>
    </template>

    <!-- ── HEADER STYLE 4: FORMAL OFFICIAL BAR ──────────────────────────────── -->
    <template v-else>
      <header class="space-y-3.5 px-5 pt-5 pb-3 sm:px-7">
        <div class="flex items-center justify-between gap-4">
          <div class="flex size-16 shrink-0 items-center justify-center sm:size-18">
            <img
              v-if="logo"
              :src="logo"
              :alt="institution.name"
              class="max-h-full max-w-full object-contain"
              @error="failedLogo = logoUrl"
            >
          </div>

          <div class="min-w-0 flex-1 space-y-0.5 text-center">
            <h2 class="text-lg font-extrabold uppercase tracking-wide text-highlighted sm:text-2xl">
              {{ institution.name }}
            </h2>

            <p
              v-for="line in contact"
              :key="line"
              class="text-[11px] text-muted"
            >
              {{ line }}
            </p>
          </div>

          <div
            v-if="resolved.show_photo"
            class="flex shrink-0 flex-col items-center gap-1"
          >
            <div class="flex h-20 w-18 items-center justify-center overflow-hidden rounded-sm border border-accented bg-muted/20 p-0.5">
              <img
                v-if="photoUrl"
                :src="photoUrl"
                :alt="learnerName"
                class="size-full object-cover"
                @error="failedPhoto = photoUrl"
              >

              <div
                v-else
                class="flex size-full items-center justify-center text-base font-bold text-ink-highlighted"
                :style="{ backgroundColor: generateColor(card.learner.id) }"
              >
                {{ learnerInitials }}
              </div>
            </div>

            <span class="text-[9px] font-semibold uppercase tracking-wider text-muted">
              {{ t("assessment.report.studentPhoto") }}
            </span>
          </div>

          <div
            v-else
            class="size-16 shrink-0"
          />
        </div>

        <div
          class="rounded-md px-4 py-2.5 text-center"
          :style="{ backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }"
        >
          <p class="text-sm font-bold uppercase tracking-[0.18em]">
            {{ heading }}
          </p>

          <p
            v-if="card.period || card.year"
            class="mt-0.5 text-[11px] uppercase tracking-wider"
            :style="{ color: 'var(--rc-header-muted)' }"
          >
            {{ [card.period?.name, card.year?.name].filter(Boolean).join(" · ") }}
          </p>
        </div>
      </header>
    </template>

    <!-- ── BODY WITH OPTIONAL CREST WATERMARK & DRAGGABLE SECTION ORDER ─────── -->
    <div class="relative space-y-5 px-5 py-4 sm:px-7 sm:pb-6">
      <!-- Subtle school crest watermark -->
      <div
        v-if="resolved.show_watermark && logo"
        class="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none"
        aria-hidden="true"
      >
        <img
          :src="logo"
          alt=""
          class="w-64 max-w-[55%] opacity-[0.045] grayscale"
        >
      </div>

      <!-- Draft banner -->
      <div
        v-if="card.status === 'draft'"
        class="relative flex justify-end print:hidden"
      >
        <UBadge
          :label="t('assessment.report.draft')"
          color="warning"
          variant="subtle"
          size="sm"
        />
      </div>

      <!-- Ordered sections -->
      <template
        v-for="sectionId in visibleSections"
        :key="sectionId"
      >
        <!-- 1. STUDENT INFO -->
        <section
          v-if="sectionId === 'student_info'"
          class="relative"
        >
          <table
            class="w-full border-collapse text-xs"
            :class="isBoxedBio ? 'border border-default' : ''"
          >
            <tbody>
              <tr
                v-for="(row, rowIdx) in bioRows"
                :key="rowIdx"
                :class="isBoxedBio ? 'border-b border-default last:border-b-0' : ''"
              >
                <th
                  class="w-[18%] px-2.5 py-1.5 text-start font-medium text-muted"
                  :class="isBoxedBio ? 'border-e border-default bg-muted/35' : ''"
                >
                  {{ row.left.label }}
                </th>

                <td
                  class="w-[32%] px-2.5 py-1.5 font-semibold text-highlighted"
                  :class="[
                    isBoxedBio ? 'border-e border-default' : '',
                    row.left.accent ? 'tabular-nums' : '',
                  ]"
                  :style="row.left.accent && !isFormal ? { color: 'var(--rc-accent)' } : undefined"
                >
                  {{ row.left.value }}
                </td>

                <th
                  class="w-[20%] px-2.5 py-1.5 text-start font-medium text-muted"
                  :class="isBoxedBio ? 'border-e border-default bg-muted/35' : ''"
                >
                  {{ row.right.label }}
                </th>

                <td class="w-[30%] px-2.5 py-1.5 font-semibold text-highlighted tabular-nums">
                  {{ row.right.value }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- 2. SUBJECTS TABLE -->
        <section
          v-else-if="sectionId === 'subjects_table'"
          class="relative"
        >
          <!-- Mobile subject cards (screen only, never in print or live sheet preview) -->
          <ul
            v-if="useMobileCards"
            class="divide-y divide-default overflow-hidden rounded-md border border-default print:hidden"
          >
            <li
              v-for="(subject, subjectIdx) in card.subjects"
              :key="subject.course_id"
              class="space-y-2 p-3"
              :style="resolved.alternating_rows && subjectIdx % 2 === 1 ? { backgroundColor: 'var(--rc-stripe)' } : undefined"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-highlighted">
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
                  <span class="text-sm font-bold text-highlighted">
                    {{ formatScore(subject.total, locale) }}
                  </span>

                  <span
                    class="text-xs font-bold"
                    :style="{ color: subject.is_pass === false ? 'var(--ui-error)' : 'var(--rc-secondary)' }"
                  >
                    {{ subject.grade ?? "—" }}
                  </span>
                </div>
              </div>

              <dl class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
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

                <div
                  v-if="card.show_positions && subject.position !== null"
                  class="flex items-center gap-1"
                >
                  <dt>{{ t("assessment.report.position") }}:</dt>

                  <dd class="font-medium text-default tabular-nums">
                    {{ formatOrdinal(subject.position, locale) }}
                  </dd>
                </div>
              </dl>
            </li>
          </ul>

          <div
            class="overflow-x-auto"
            :class="useMobileCards ? 'hidden print:block' : ''"
          >
            <table
              class="w-full border-collapse text-xs"
              :class="[
                resolved.table_style === 'boxed' ? 'border border-accented' : '',
                resolved.table_style === 'lined' ? 'border-y-2 border-accented' : '',
                resolved.table_style === 'dark_header' && isFormal ? 'border border-default' : '',
              ]"
            >
              <thead>
                <tr
                  :class="[
                    resolved.table_style === 'boxed' ? 'border-b border-accented bg-muted/45 text-highlighted' : '',
                    resolved.table_style === 'lined' ? 'border-b-2 border-accented text-highlighted' : '',
                    resolved.table_style === 'dark_header' ? '' : '',
                  ]"
                  :style="resolved.table_style === 'dark_header'
                    ? { backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }
                    : undefined"
                >
                  <th
                    class="px-2.5 py-2 text-start text-[11px] font-bold uppercase tracking-wider"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default/60' : ''"
                  >
                    {{ terms.course }}
                  </th>

                  <th
                    v-for="component in card.components"
                    :key="component.id"
                    class="px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wider"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default/60' : ''"
                  >
                    <div>{{ component.name }}</div>

                    <div class="font-normal opacity-80">
                      ({{ component.weight }}%)
                    </div>
                  </th>

                  <th
                    class="px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wider"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default/60' : ''"
                  >
                    <div>{{ t("assessment.report.total") }}</div>

                    <div class="font-normal opacity-80">
                      (100%)
                    </div>
                  </th>

                  <th
                    v-if="card.show_positions"
                    class="px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wider"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default/60' : ''"
                  >
                    {{ t("assessment.report.position") }}
                  </th>

                  <th
                    class="px-2 py-2 text-center text-[10px] font-bold uppercase tracking-wider"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default/60' : ''"
                  >
                    {{ t("assessment.report.grade") }}
                  </th>

                  <th class="px-2.5 py-2 text-start text-[10px] font-bold uppercase tracking-wider">
                    {{ t("assessment.report.remark") }}
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="(subject, subjectIdx) in card.subjects"
                  :key="subject.course_id"
                  class="border-b border-default last:border-b-0"
                  :style="resolved.alternating_rows && subjectIdx % 2 === 1 ? { backgroundColor: 'var(--rc-stripe)' } : undefined"
                >
                  <td
                    class="px-2.5 py-2 font-medium text-highlighted"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default' : ''"
                  >
                    {{ subject.name }}
                  </td>

                  <td
                    v-for="component in card.components"
                    :key="component.id"
                    class="px-2 py-2 text-center tabular-nums text-default"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default' : ''"
                  >
                    {{ formatScore(subject.components.find(item => item.component_id === component.id)?.score, locale) }}
                  </td>

                  <td
                    class="px-2 py-2 text-center font-semibold tabular-nums"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default' : ''"
                    :style="{ color: isFormal ? undefined : 'var(--rc-accent)' }"
                  >
                    {{ formatScore(subject.total, locale) }}
                  </td>

                  <td
                    v-if="card.show_positions"
                    class="px-2 py-2 text-center tabular-nums text-default"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default' : ''"
                  >
                    {{ subject.position !== null ? formatOrdinal(subject.position, locale) : "—" }}
                  </td>

                  <td
                    class="px-2 py-2 text-center font-bold"
                    :class="resolved.table_style === 'boxed' || isFormal ? 'border-e border-default' : ''"
                    :style="{ color: subject.is_pass === false ? 'var(--ui-error)' : (isFormal ? undefined : 'var(--rc-secondary)') }"
                  >
                    {{ subject.grade ?? "—" }}
                  </td>

                  <td class="px-2.5 py-2 text-default">
                    {{ subject.remark ?? "" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- 3. PERFORMANCE SUMMARY -->
        <section
          v-else-if="sectionId === 'summary'"
          class="relative"
        >
          <!-- Formal 4-column summary strip (Image 5) -->
          <div
            v-if="isFormal"
            class="grid grid-cols-2 divide-x divide-y divide-default border border-default border-t-2 sm:grid-cols-4 sm:divide-y-0"
            :style="{ borderTopColor: 'var(--rc-accent)' }"
          >
            <div class="space-y-0.5 p-3">
              <p class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.grandTotal") }}
              </p>

              <p class="text-sm font-extrabold tabular-nums text-highlighted">
                {{ formatScore(card.total, locale) }} / {{ maxPossibleTotal }}
              </p>

              <p class="text-[10px] text-muted tabular-nums">
                {{ t("assessment.report.average") }}: {{ card.average !== null ? `${formatScore(card.average, locale)}%` : "—" }}
              </p>
            </div>

            <div class="space-y-0.5 p-3">
              <p class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.average") }}
              </p>

              <p class="text-sm font-extrabold tabular-nums text-highlighted">
                {{ card.average !== null ? `${formatScore(card.average, locale)}%` : "—" }}
              </p>

              <p
                v-if="card.show_positions && card.position !== null"
                class="text-[10px] text-muted tabular-nums"
              >
                {{ t("assessment.report.positionOf", { position: formatOrdinal(card.position, locale), total: card.class_size }) }}
              </p>
            </div>

            <div class="space-y-0.5 p-3">
              <p class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.resultLabel") }}
              </p>

              <p
                class="text-sm font-extrabold uppercase"
                :class="overallPass === true ? 'text-success' : overallPass === false ? 'text-error' : 'text-highlighted'"
              >
                {{ overallPass === true
                  ? t("assessment.report.passed")
                  : overallPass === false
                    ? t("assessment.report.needsReview")
                    : "—" }}
              </p>

              <p class="text-[10px] text-muted tabular-nums">
                {{ t("assessment.report.subjectsPassed", { passed: card.passed, total: card.subjects.length }) }}
              </p>
            </div>

            <div class="space-y-0.5 p-3">
              <p class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.attendance") }}
              </p>

              <p class="text-sm font-extrabold tabular-nums text-highlighted">
                {{ card.attendance?.rate !== null && card.attendance?.rate !== undefined ? `${card.attendance.rate}%` : "—" }}
              </p>

              <p class="text-[10px] text-muted tabular-nums">
                {{ card.attendance
                  ? t("assessment.report.attendanceValue", { attended: card.attendance.attended, total: card.attendance.counted })
                  : "—" }}
              </p>
            </div>
          </div>

          <!-- Compact horizontal performance summary ribbon (Image 4) -->
          <div
            v-else
            class="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-md border border-default bg-muted/40 px-4 py-2.5 text-xs"
          >
            <span class="font-bold uppercase tracking-wider text-highlighted">
              {{ t("assessment.report.performanceSummary") }}
            </span>

            <div class="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
              <span>
                <span class="text-muted">{{ t("assessment.report.total") }}:</span>

                <strong
                  class="ms-1 font-bold"
                  :style="{ color: 'var(--rc-accent)' }"
                >{{ formatScore(card.total, locale) }}</strong>
              </span>

              <span>
                <span class="text-muted">{{ t("assessment.report.subjectsCount") }}:</span>

                <strong class="ms-1 font-bold text-highlighted">{{ card.subjects.length }}</strong>
              </span>

              <span>
                <span class="text-muted">{{ t("assessment.report.average") }}:</span>

                <strong
                  class="ms-1 font-bold"
                  :style="{ color: 'var(--rc-accent)' }"
                >{{ card.average !== null ? `${formatScore(card.average, locale)}%` : "—" }}</strong>
              </span>

              <span v-if="card.attendance">
                <span class="text-muted">{{ t("assessment.report.attendance") }}:</span>

                <strong class="ms-1 font-bold text-highlighted">
                  {{ card.attendance.attended }}/{{ card.attendance.counted }}
                </strong>
              </span>
            </div>
          </div>
        </section>

        <!-- 4. SUBJECT PERFORMANCE ANALYSIS CHART -->
        <section
          v-else-if="sectionId === 'performance_chart' && card.subjects.length > 0"
          class="relative"
        >
          <AssessmentReportChart
            :subjects="card.subjects"
            :learner-label="t('assessment.report.chart.learnerScore', { name: card.learner.first_name })"
            :primary-color="chartColors.primary"
            :secondary-color="chartColors.secondary"
            :topper-color="chartColors.topper"
          />
        </section>

        <!-- 5. GRADING SCALE -->
        <section
          v-else-if="sectionId === 'grading_scale' && card.scheme"
          class="relative space-y-2"
        >
          <!-- Formal full-width dark bar + bordered table (Image 5) -->
          <template v-if="isFormal">
            <div
              class="rounded-t-md px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
              :style="{ backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }"
            >
              {{ t("assessment.report.gradingScale") }}
            </div>

            <table class="-mt-2 w-full border-collapse border border-default text-xs">
              <thead>
                <tr class="border-b border-default bg-muted/40 text-[10px] font-bold uppercase tracking-wider text-muted">
                  <th class="border-e border-default px-3 py-1.5 text-center">
                    {{ t("assessment.report.grade") }}
                  </th>

                  <th class="border-e border-default px-3 py-1.5 text-center">
                    {{ t("assessment.report.scoreRange") }}
                  </th>

                  <th class="px-3 py-1.5 text-start">
                    {{ t("assessment.report.remark") }}
                  </th>
                </tr>
              </thead>

              <tbody class="divide-y divide-default">
                <tr
                  v-for="(band, bandIdx) in card.scheme.bands"
                  :key="band.grade"
                  :style="resolved.alternating_rows && bandIdx % 2 === 1 ? { backgroundColor: 'var(--rc-stripe)' } : undefined"
                >
                  <td class="border-e border-default px-3 py-1 text-center font-bold text-highlighted">
                    {{ band.grade }}
                  </td>

                  <td class="border-e border-default px-3 py-1 text-center tabular-nums text-default">
                    {{ formatScore(band.min_score, locale, 2) }}% – {{ formatScore(band.max_score, locale, 2) }}%
                  </td>

                  <td class="px-3 py-1 text-default">
                    {{ band.remark ?? "—" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </template>

          <!-- Compact 2-column institutional Grading System (Images 1–4) -->
          <template v-else>
            <div class="flex items-center gap-2">
              <span
                v-if="resolved.header_style === 'banner'"
                class="inline-block rounded-sm px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                :style="{ backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }"
              >
                {{ t("assessment.report.gradingScale") }}
              </span>

              <h3
                v-else
                class="text-[11px] font-bold uppercase tracking-wider"
                :class="resolved.template === 'minimal' ? 'border-s-4 ps-2' : ''"
                :style="resolved.template === 'minimal'
                  ? { borderColor: 'var(--rc-accent)', color: 'var(--rc-accent)' }
                  : { color: 'var(--rc-accent)' }"
              >
                {{ t("assessment.report.gradingScale") }}
              </h3>
            </div>

            <div class="grid grid-cols-2 gap-x-8 gap-y-1 border-t border-default pt-2 text-[11px] sm:grid-cols-3">
              <div
                v-for="band in card.scheme.bands"
                :key="band.grade"
                class="grid grid-cols-[2.2rem_4.5rem_1fr] items-baseline gap-2"
              >
                <span class="font-bold text-highlighted">{{ band.grade }}</span>

                <span class="tabular-nums text-muted">
                  {{ formatScore(band.min_score, locale, 2) }}–{{ formatScore(band.max_score, locale, 2) }}
                </span>

                <span class="truncate text-default">{{ band.remark ?? "" }}</span>
              </div>
            </div>
          </template>
        </section>

        <!-- 6. BEHAVIOUR & CHARACTER -->
        <section
          v-else-if="sectionId === 'behaviour'"
          class="relative overflow-hidden rounded-md border border-default"
        >
          <div
            class="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
            :style="isFormal
              ? { backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }
              : undefined"
            :class="isFormal ? '' : 'border-b border-default bg-muted/40 text-highlighted'"
          >
            {{ t("assessment.report.behaviourTitle") }}
          </div>

          <dl class="grid divide-y divide-default text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div class="space-y-0.5 p-3">
              <dt class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.conduct") }}
              </dt>

              <dd class="text-highlighted">
                {{ card.remarks.conduct || "—" }}
              </dd>
            </div>

            <div class="space-y-0.5 p-3">
              <dt class="text-[10px] font-bold uppercase tracking-wider text-muted">
                {{ t("assessment.report.interest") }}
              </dt>

              <dd class="text-highlighted">
                {{ card.remarks.interest || "—" }}
              </dd>
            </div>
          </dl>
        </section>

        <!-- 7. TEACHER REMARKS & SIGNATURES -->
        <section
          v-else-if="sectionId === 'remarks'"
          class="relative overflow-hidden rounded-md border border-default"
        >
          <div
            class="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
            :style="isFormal
              ? { backgroundColor: 'var(--rc-accent)', color: 'var(--rc-header-fg)' }
              : undefined"
            :class="isFormal ? '' : 'border-b border-default bg-muted/40 text-highlighted'"
          >
            {{ t("assessment.report.remarksAndSignatures") }}
          </div>

          <dl class="grid divide-y divide-default text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div class="flex flex-col justify-between gap-4 p-3.5">
              <div class="space-y-1">
                <dt class="text-[10px] font-bold uppercase tracking-wider text-muted">
                  {{ t("assessment.report.classTeacherRemark") }}
                </dt>

                <dd class="min-h-8 whitespace-pre-line leading-relaxed text-highlighted">
                  {{ card.remarks.class_teacher_remark || "—" }}
                </dd>
              </div>

              <div
                v-if="resolved.show_signatures"
                class="border-t border-dashed border-accented pt-1.5 text-end text-[10px] font-semibold uppercase tracking-wider text-muted"
              >
                {{ t("assessment.report.classTeacherSignature") }}
              </div>
            </div>

            <div class="flex flex-col justify-between gap-4 p-3.5">
              <div class="space-y-1">
                <dt class="text-[10px] font-bold uppercase tracking-wider text-muted">
                  {{ t("assessment.report.headTeacherRemark") }}
                </dt>

                <dd class="min-h-8 whitespace-pre-line leading-relaxed text-highlighted">
                  {{ card.remarks.head_teacher_remark || "—" }}
                </dd>
              </div>

              <div
                v-if="resolved.show_signatures"
                class="border-t border-dashed border-accented pt-1.5 text-end text-[10px] font-semibold uppercase tracking-wider text-muted"
              >
                {{ t("assessment.report.headTeacherSignature") }}
              </div>
            </div>
          </dl>
        </section>
      </template>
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
    margin: 10mm;
  }
}
</style>
