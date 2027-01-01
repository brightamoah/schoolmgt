<script lang="ts" setup>
import type { ButtonProps } from "@nuxt/ui";

type ShowcaseTab = "overview" | "attendance" | "fees" | "family";

const { primaryLink, secondaryLink, highlights } = defineProps<{
  primaryLink: ButtonProps;
  secondaryLink: ButtonProps;
  highlights: Array<{ label: string; icon: string }>;
}>();

const { t } = useI18n();
const { name: tenantName } = useTenant();

const activeTab = ref<ShowcaseTab>("overview");
const heroSection = useTemplateRef<HTMLElement>("heroSection");
const copy = useTemplateRef<HTMLElement>("copy");
const stageRef = useTemplateRef<HTMLElement>("stage");

// Smooth damped 3D tilt + subtle parallax on the dashboard preview in response to pointer movement
const stageStyle = ref<Record<string, string>>({});

let stageRaf = 0;
let stageLast = 0;
let curRx = 0;
let curRy = 0;
let curTx = 0;
let curTy = 0;
let targetRx = 0;
let targetRy = 0;
let targetTx = 0;
let targetTy = 0;
let stageReducedMotion = false;

function tickStage(now: number) {
  stageRaf = 0;
  const dt = Math.min(0.05, Math.max(0.001, (now - stageLast) / 1000));
  stageLast = now;
  const ease = 1 - Math.exp(-dt * 8);
  curRx += (targetRx - curRx) * ease;
  curRy += (targetRy - curRy) * ease;
  curTx += (targetTx - curTx) * ease;
  curTy += (targetTy - curTy) * ease;

  const settled = Math.abs(targetRx - curRx) < 0.01
    && Math.abs(targetRy - curRy) < 0.01
    && Math.abs(targetTx - curTx) < 0.05
    && Math.abs(targetTy - curTy) < 0.05;

  if (settled) {
    curRx = targetRx;
    curRy = targetRy;
    curTx = targetTx;
    curTy = targetTy;
  }

  stageStyle.value = curRx === 0 && curRy === 0 && curTx === 0 && curTy === 0
    ? {}
    : {
        transform: `perspective(1400px) translate3d(${curTx.toFixed(2)}px, ${curTy.toFixed(2)}px, 0) rotateX(${curRx.toFixed(2)}deg) rotateY(${curRy.toFixed(2)}deg)`,
      };

  if (!settled) {
    stageRaf = requestAnimationFrame(tickStage);
  }
}

function wakeStage() {
  if (!stageRaf) {
    stageLast = performance.now();
    stageRaf = requestAnimationFrame(tickStage);
  }
}

function onHeroPointerMove(event: PointerEvent) {
  if (stageReducedMotion || event.pointerType === "touch") return;
  const box = (stageRef.value ?? heroSection.value)?.getBoundingClientRect();
  if (!box || box.width === 0 || box.height === 0) return;
  const nx = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width - 0.5) * 2));
  const ny = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height - 0.5) * 2));
  targetRy = nx * 4.2;
  targetRx = -ny * 3.2;
  targetTx = nx * 7;
  targetTy = ny * 5;
  wakeStage();
}

function onHeroPointerLeave() {
  targetRx = 0;
  targetRy = 0;
  targetTx = 0;
  targetTy = 0;
  wakeStage();
}

onMounted(() => {
  stageReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
});

onBeforeUnmount(() => {
  if (stageRaf) cancelAnimationFrame(stageRaf);
});

const displayInstitution = computed<string>(() => tenantName.value || t("home.preview.sampleInstitution"));

const moduleTabs = computed(() => ([
  {
    key: "overview" as const,
    icon: "i-lucide-layout-dashboard",
    label: t("home.showcase.tabs.overview"),
  },
  {
    key: "attendance" as const,
    icon: "i-lucide-clipboard-check",
    label: t("home.showcase.tabs.attendance"),
  },
  {
    key: "fees" as const,
    icon: "i-lucide-wallet",
    label: t("home.showcase.tabs.fees"),
  },
  {
    key: "family" as const,
    icon: "i-lucide-users",
    label: t("home.showcase.tabs.family"),
  },
]));

const secondaryNav = computed(() => ([
  {
    key: "academics",
    icon: "i-lucide-book-open",
    label: t("home.showcase.nav.academics"),
  },
  {
    key: "learners",
    icon: "i-lucide-users-round",
    label: t("home.audiences.learners.title"),
  },
  {
    key: "assessment",
    icon: "i-lucide-graduation-cap",
    label: t("home.showcase.nav.assessment"),
  },
  {
    key: "schedule",
    icon: "i-lucide-calendar",
    label: t("home.showcase.nav.schedule"),
  },
  {
    key: "settings",
    icon: "i-lucide-settings",
    label: t("nav.settings"),
  },
]));

const overviewMetrics = computed(() => ([
  {
    key: "learners",
    value: "412",
    label: t("home.showcase.overview.metrics.learners.label"),
    meta: t("home.showcase.overview.metrics.learners.meta"),
  },
  {
    key: "attendance",
    value: "98.4%",
    label: t("home.showcase.overview.metrics.attendance.label"),
    meta: t("home.showcase.overview.metrics.attendance.meta"),
  },
  {
    key: "fees",
    value: "86%",
    label: t("home.showcase.overview.metrics.fees.label"),
    meta: t("home.showcase.overview.metrics.fees.meta"),
  },
  {
    key: "classes",
    value: "14",
    label: t("home.showcase.overview.metrics.classes.label"),
    meta: t("home.showcase.overview.metrics.classes.meta"),
  },
]));

const weeklyAttendance = computed(() => ([
  {
    day: t("home.showcase.overview.days.mon"),
    pct: 97,
    height: "h-28",
  },
  {
    day: t("home.showcase.overview.days.tue"),
    pct: 99,
    height: "h-36",
  },
  {
    day: t("home.showcase.overview.days.wed"),
    pct: 96,
    height: "h-24",
  },
  {
    day: t("home.showcase.overview.days.thu"),
    pct: 98,
    height: "h-32",
  },
  {
    day: t("home.showcase.overview.days.fri"),
    pct: 99,
    height: "h-36",
    current: true,
  },
]));

const overviewProgress = computed(() => ([
  {
    key: "attendance",
    label: t("home.showcase.tabs.attendance"),
    value: 98,
    display: "14 / 14",
  },
  {
    key: "fees",
    label: t("home.showcase.tabs.fees"),
    value: 86,
    display: "86%",
  },
  {
    key: "assessment",
    label: t("home.showcase.nav.assessment"),
    value: 79,
    display: "11 / 14",
  },
]));

const overviewFeed = computed(() => ([
  {
    key: "morningRoll",
    icon: "i-lucide-clipboard-check",
    title: t("home.preview.data.staff.rows.morningRoll.title"),
    subtitle: t("home.preview.data.staff.rows.morningRoll.subtitle"),
    badge: t("home.preview.data.staff.rows.morningRoll.badge"),
    badgeColor: "success" as const,
    time: "08:30",
  },
  {
    key: "feeReceipt",
    icon: "i-lucide-receipt",
    title: t("home.preview.data.families.rows.feeReceipt.title"),
    subtitle: t("home.preview.data.families.rows.feeReceipt.subtitle"),
    badge: t("home.preview.data.families.rows.feeReceipt.badge"),
    badgeColor: "success" as const,
    time: "09:20",
  },
  {
    key: "termReports",
    icon: "i-lucide-file-text",
    title: t("home.preview.data.staff.rows.termReports.title"),
    subtitle: t("home.preview.data.staff.rows.termReports.subtitle"),
    badge: t("home.preview.data.staff.rows.termReports.badge"),
    badgeColor: "primary" as const,
    time: "11:00",
  },
  {
    key: "labResult",
    icon: "i-lucide-graduation-cap",
    title: t("home.preview.data.learners.rows.labResult.title"),
    subtitle: t("home.preview.data.learners.rows.labResult.subtitle"),
    badge: t("home.preview.data.learners.rows.labResult.badge"),
    badgeColor: "primary" as const,
    time: "13:15",
  },
  {
    key: "parentMeeting",
    icon: "i-lucide-calendar",
    title: t("home.preview.data.staff.rows.parentMeeting.title"),
    subtitle: t("home.preview.data.staff.rows.parentMeeting.subtitle"),
    badge: t("home.preview.data.staff.rows.parentMeeting.badge"),
    badgeColor: "neutral" as const,
    time: "15:30",
  },
]));

const registerRows = computed(() => ([
  {
    id: "1",
    initials: "AM",
    name: "Ama Mensah",
    code: "STD-2026-001",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "07:52",
  },
  {
    id: "2",
    initials: "KB",
    name: "Kwame Boateng",
    code: "STD-2026-002",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "07:55",
  },
  {
    id: "3",
    initials: "AO",
    name: "Abena Osei",
    code: "STD-2026-003",
    status: t("home.showcase.attendance.late"),
    color: "warning" as const,
    time: "08:14",
  },
  {
    id: "4",
    initials: "KO",
    name: "Kofi Owusu",
    code: "STD-2026-004",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "07:48",
  },
  {
    id: "5",
    initials: "EM",
    name: "Efua Mensah",
    code: "STD-2026-005",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "07:50",
  },
  {
    id: "6",
    initials: "YA",
    name: "Yaw Adjei",
    code: "STD-2026-006",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "07:57",
  },
  {
    id: "7",
    initials: "AB",
    name: "Akosua Boateng",
    code: "STD-2026-007",
    status: t("home.showcase.attendance.present"),
    color: "success" as const,
    time: "08:01",
  },
]));

const feeRows = computed(() => ([
  {
    id: "INV-0142",
    learner: "Ama Mensah",
    className: "Primary 4",
    amount: "GHS 1,300.00",
    status: t("home.showcase.fees.paid"),
    color: "success" as const,
  },
  {
    id: "INV-0143",
    learner: "Kwame Boateng",
    className: "Primary 4",
    amount: "GHS 800.00",
    status: t("home.showcase.fees.partPaid"),
    color: "warning" as const,
  },
  {
    id: "INV-0144",
    learner: "Abena Osei",
    className: "Primary 5",
    amount: "GHS 1,300.00",
    status: t("home.showcase.fees.paid"),
    color: "success" as const,
  },
  {
    id: "INV-0145",
    learner: "Kofi Owusu",
    className: "Primary 5",
    amount: "GHS 1,300.00",
    status: t("home.showcase.fees.paid"),
    color: "success" as const,
  },
  {
    id: "INV-0146",
    learner: "Efua Mensah",
    className: "Primary 6",
    amount: "GHS 950.00",
    status: t("home.showcase.fees.partPaid"),
    color: "warning" as const,
  },
  {
    id: "INV-0147",
    learner: "Yaw Adjei",
    className: "Primary 6",
    amount: "GHS 1,450.00",
    status: t("home.showcase.fees.paid"),
    color: "success" as const,
  },
]));

const familyRows = computed(() => ([
  {
    key: "checkIn",
    icon: "i-lucide-circle-check",
    title: t("home.preview.data.families.rows.checkIn.title"),
    subtitle: t("home.preview.data.families.rows.checkIn.subtitle"),
    badge: t("home.preview.data.families.rows.checkIn.badge"),
    badgeColor: "success" as const,
    time: "08:12",
  },
  {
    key: "feeReceipt",
    icon: "i-lucide-receipt",
    title: t("home.preview.data.families.rows.feeReceipt.title"),
    subtitle: t("home.preview.data.families.rows.feeReceipt.subtitle"),
    badge: t("home.preview.data.families.rows.feeReceipt.badge"),
    badgeColor: "neutral" as const,
    time: "09:20",
  },
  {
    key: "weeklyNote",
    icon: "i-lucide-mail",
    title: t("home.preview.data.families.rows.weeklyNote.title"),
    subtitle: t("home.preview.data.families.rows.weeklyNote.subtitle"),
    badge: t("home.preview.data.families.rows.weeklyNote.badge"),
    badgeColor: "primary" as const,
    time: "10:45",
  },
  {
    key: "labResult",
    icon: "i-lucide-graduation-cap",
    title: t("home.preview.data.learners.rows.labResult.title"),
    subtitle: t("home.preview.data.learners.rows.labResult.subtitle"),
    badge: t("home.preview.data.learners.rows.labResult.badge"),
    badgeColor: "success" as const,
    time: "13:15",
  },
  {
    key: "assignment",
    icon: "i-lucide-book-open",
    title: t("home.preview.data.learners.rows.assignment.title"),
    subtitle: t("home.preview.data.learners.rows.assignment.subtitle"),
    badge: t("home.preview.data.learners.rows.assignment.badge"),
    badgeColor: "warning" as const,
    time: "14:40",
  },
]));

const sideSummary = computed(() => ({
  overview: {
    eyebrow: t("home.showcase.rail.overview.eyebrow"),
    value: "14 / 14",
    title: t("home.showcase.rail.overview.title"),
    description: t("home.showcase.rail.overview.description"),
    bullets: [
      t("home.showcase.rail.overview.b1"),
      t("home.showcase.rail.overview.b2"),
      t("home.showcase.rail.overview.b3"),
    ],
  },
  attendance: {
    eyebrow: t("home.showcase.rail.attendance.eyebrow"),
    value: "96.4%",
    title: t("home.showcase.rail.attendance.title"),
    description: t("home.showcase.rail.attendance.description"),
    bullets: [
      t("home.showcase.rail.attendance.b1"),
      t("home.showcase.rail.attendance.b2"),
      t("home.showcase.rail.attendance.b3"),
    ],
  },
  fees: {
    eyebrow: t("home.showcase.rail.fees.eyebrow"),
    value: "86%",
    title: t("home.showcase.rail.fees.title"),
    description: t("home.showcase.rail.fees.description"),
    bullets: [
      t("home.showcase.rail.fees.b1"),
      t("home.showcase.rail.fees.b2"),
      t("home.showcase.rail.fees.b3"),
    ],
  },
  family: {
    eyebrow: t("home.showcase.rail.family.eyebrow"),
    value: "100%",
    title: t("home.showcase.rail.family.title"),
    description: t("home.showcase.rail.family.description"),
    bullets: [
      t("home.showcase.rail.family.b1"),
      t("home.showcase.rail.family.b2"),
      t("home.showcase.rail.family.b3"),
    ],
  },
}[activeTab.value]));
</script>

<template>
  <section
    ref="heroSection"
    class="relative isolate overflow-hidden bg-default"
    @pointermove="onHeroPointerMove"
    @pointerleave="onHeroPointerLeave"
  >
    <HomeHeroCubeLogo :copy="copy" />

    <UContainer class="relative z-10 pt-10 sm:pt-16 lg:pt-20 pb-16 sm:pb-24">
      <!-- Centered editorial hero header over the interactive 3D WebGPU cube field -->
      <div
        ref="copy"
        class="mx-auto flex max-w-3xl flex-col items-center text-center"
      >
        <p class="inline-flex items-center gap-2 rounded-full border border-default bg-default px-3.5 py-1 text-xs font-medium text-default shadow-xs animate-rise">
          <span class="size-1.5 rounded-full bg-primary" />

          <span class="max-w-64 truncate sm:max-w-sm">{{ tenantName || t("home.hero.eyebrow") }}</span>
        </p>

        <h1
          class="mt-6 text-4xl font-semibold leading-[1.04] tracking-[-0.04em] text-highlighted sm:text-5xl lg:text-[4rem] animate-rise"
          style="--delay: 1"
        >
          {{ t("home.hero.titlePrimary") }}
          <span class="relative inline-block text-primary">
            {{ t("home.hero.titleAccent") }}

            <DoodleUnderline class="absolute -bottom-1.5 left-0 h-3 w-full text-primary/80" />
          </span>
        </h1>

        <p
          class="mt-6 max-w-2xl text-base leading-relaxed text-default sm:text-lg lg:text-[1.125rem] animate-rise"
          style="--delay: 2"
        >
          {{ t("home.hero.lead") }}
        </p>

        <div
          class="mt-8 flex flex-wrap items-center justify-center gap-3 animate-rise"
          style="--delay: 2"
        >
          <UButton
            v-bind="primaryLink"
            size="xl"
          />

          <UButton
            v-bind="secondaryLink"
            size="xl"
          />
        </div>

        <ul
          class="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-default pt-5 text-xs font-medium text-default sm:text-sm animate-rise"
          style="--delay: 3"
        >
          <li
            v-for="item in highlights"
            :key="item.label"
            class="flex items-center gap-1.5"
          >
            <UIcon
              :name="item.icon"
              class="size-4 shrink-0 text-primary"
            />

            <span>{{ item.label }}</span>
          </li>
        </ul>
      </div>

      <!-- Framed full-width interactive product stage -->
      <div
        class="mt-14 sm:mt-16 animate-rise"
        style="--delay: 3"
      >
        <div
          ref="stage"
          class="rounded-2xl border border-default bg-muted p-2 sm:p-3 will-change-transform"
          :style="stageStyle"
        >
          <div class="surface shadow-raised overflow-hidden rounded-xl text-left">
            <!-- Workspace header bar -->
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default bg-muted/30 px-4 py-2.5 sm:px-5">
              <div class="flex min-w-0 items-center gap-2.5">
                <AppLogo
                  variant="mark"
                  class="h-6 w-auto shrink-0"
                />

                <span class="truncate text-sm font-semibold text-highlighted">
                  {{ displayInstitution }}
                </span>

                <span
                  class="hidden text-dimmed sm:inline"
                  aria-hidden="true"
                >/</span>

                <span class="hidden text-xs text-muted sm:inline">
                  {{ t("home.preview.termLabel") }}
                </span>
              </div>

              <div
                class="flex flex-wrap items-center gap-1"
                role="tablist"
                :aria-label="t('home.showcase.switcherLabel')"
              >
                <UButton
                  v-for="tab in moduleTabs"
                  :key="tab.key"
                  :label="tab.label"
                  :icon="tab.icon"
                  :color="activeTab === tab.key ? 'primary' : 'neutral'"
                  :variant="activeTab === tab.key ? 'soft' : 'ghost'"
                  size="xs"
                  role="tab"
                  :aria-selected="activeTab === tab.key"
                  @click="activeTab = tab.key"
                />
              </div>

              <div class="hidden items-center gap-3 md:flex">
                <span class="inline-flex items-center gap-1.5 rounded-md border border-default bg-default px-2.5 py-1 text-xs text-muted">
                  <UIcon
                    name="i-lucide-search"
                    class="size-3.5 text-dimmed"
                  />

                  <span>{{ t("home.showcase.quickJump") }}</span>

                  <UKbd
                    value="Ctrl"
                    size="sm"
                  />

                  <UKbd
                    value="K"
                    size="sm"
                  />
                </span>

                <span class="flex items-center gap-1.5 text-xs text-muted">
                  <span class="size-1.5 rounded-full bg-primary" />

                  <span>{{ t("home.preview.liveStatus") }}</span>
                </span>
              </div>
            </div>

            <!-- Workspace 3-zone body -->
            <div class="grid divide-y divide-default lg:min-h-[33rem] lg:grid-cols-[13rem_1fr] lg:divide-x lg:divide-y-0 xl:grid-cols-[13rem_1fr_17.5rem]">
              <!-- Left navigation rail -->
              <aside class="hidden flex-col justify-between bg-muted/20 p-4 lg:flex">
                <div class="space-y-1.5">
                  <UButton
                    v-for="tab in moduleTabs"
                    :key="tab.key"
                    :label="tab.label"
                    :icon="tab.icon"
                    :color="activeTab === tab.key ? 'primary' : 'neutral'"
                    :variant="activeTab === tab.key ? 'soft' : 'ghost'"
                    size="sm"
                    block
                    class="justify-start"
                    @click="activeTab = tab.key"
                  />

                  <div class="my-3 border-t border-default" />

                  <div
                    v-for="item in secondaryNav"
                    :key="item.key"
                    class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted"
                  >
                    <UIcon
                      :name="item.icon"
                      class="size-4 shrink-0 text-dimmed"
                    />

                    <span class="truncate">{{ item.label }}</span>
                  </div>
                </div>

                <div class="mt-6 space-y-2.5">
                  <div class="rounded-lg border border-default bg-default px-3 py-2.5 text-xs">
                    <p class="font-medium text-highlighted">
                      {{ t("home.preview.termLabel") }}
                    </p>

                    <p class="mt-0.5 text-muted">
                      412 {{ t("home.showcase.overview.metrics.learners.label").toLowerCase() }} · 14 {{ t("home.showcase.overview.metrics.classes.label").toLowerCase() }}
                    </p>
                  </div>

                  <div class="flex items-center gap-2 rounded-lg border border-default bg-default px-3 py-2 text-xs text-muted">
                    <UIcon
                      name="i-lucide-wifi"
                      class="size-3.5 shrink-0 text-primary"
                    />

                    <span class="truncate">{{ t("home.showcase.offlineReady") }}</span>
                  </div>
                </div>
              </aside>

              <!-- Center interactive canvas -->
              <div
                v-auto-animate
                class="flex min-w-0 flex-col bg-default"
              >
                <!-- Overview view -->
                <div
                  v-if="activeTab === 'overview'"
                  key="overview"
                  class="flex flex-1 flex-col divide-y divide-default"
                >
                  <div class="grid grid-cols-2 divide-x divide-y divide-default sm:grid-cols-4 sm:divide-y-0">
                    <div
                      v-for="metric in overviewMetrics"
                      :key="metric.key"
                      class="min-w-0 space-y-1 p-5"
                    >
                      <p class="truncate text-xs text-muted">
                        {{ metric.label }}
                      </p>

                      <p class="text-2xl font-semibold tabular-nums tracking-tight text-highlighted">
                        {{ metric.value }}
                      </p>

                      <p class="truncate text-xs text-primary">
                        {{ metric.meta }}
                      </p>
                    </div>
                  </div>

                  <div class="grid flex-1 divide-y divide-default md:grid-cols-[15.5rem_1fr] md:divide-x md:divide-y-0">
                    <!-- Weekly attendance bars -->
                    <div class="flex flex-col justify-between gap-6 p-5 sm:p-6">
                      <div class="space-y-0.5">
                        <p class="text-xs font-medium text-highlighted">
                          {{ t("home.showcase.overview.weeklyTitle") }}
                        </p>

                        <p class="text-xs text-muted">
                          {{ t("home.showcase.overview.weeklySubtitle") }}
                        </p>
                      </div>

                      <div class="grid grid-cols-5 items-end gap-2.5 pt-2">
                        <div
                          v-for="bar in weeklyAttendance"
                          :key="bar.day"
                          class="flex flex-col items-center gap-1.5"
                        >
                          <span class="text-[11px] tabular-nums text-muted">{{ bar.pct }}%</span>

                          <div
                            class="w-full rounded-sm transition-colors"
                            :class="[bar.height, bar.current ? 'bg-primary' : 'bg-primary/25']"
                          />

                          <span class="text-[11px] font-medium text-muted">{{ bar.day }}</span>
                        </div>
                      </div>
                    </div>

                    <!-- Live activity feed -->
                    <ul class="divide-y divide-default">
                      <li
                        v-for="row in overviewFeed"
                        :key="row.key"
                        class="flex items-center gap-3 px-4 py-4 transition-colors hover:bg-muted/30 sm:px-5"
                      >
                        <UIcon
                          :name="row.icon"
                          class="size-4 shrink-0 text-primary"
                        />

                        <div class="min-w-0 flex-1">
                          <p class="truncate text-sm font-medium text-highlighted">
                            {{ row.title }}
                          </p>

                          <p class="truncate text-xs text-muted">
                            {{ row.subtitle }}
                          </p>
                        </div>

                        <div class="flex shrink-0 items-center gap-2.5">
                          <UBadge
                            :label="row.badge"
                            :color="row.badgeColor"
                            variant="subtle"
                            size="sm"
                            class="hidden sm:inline-flex"
                          />

                          <span class="text-xs tabular-nums text-dimmed">{{ row.time }}</span>
                        </div>
                      </li>
                    </ul>
                  </div>

                  <!-- Term readiness progress strip -->
                  <div class="grid divide-y divide-default bg-muted/15 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div
                      v-for="item in overviewProgress"
                      :key="item.key"
                      class="space-y-2 px-5 py-4"
                    >
                      <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-medium text-default">{{ item.label }}</span>

                        <span class="font-semibold tabular-nums text-highlighted">{{ item.display }}</span>
                      </div>

                      <UProgress
                        :model-value="item.value"
                        size="sm"
                      />
                    </div>
                  </div>
                </div>

                <!-- Attendance view -->
                <div
                  v-else-if="activeTab === 'attendance'"
                  key="attendance"
                  class="flex flex-1 flex-col divide-y divide-default"
                >
                  <div class="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p class="text-sm font-semibold text-highlighted">
                        {{ t("home.showcase.attendance.title") }}
                      </p>

                      <p class="text-xs text-muted">
                        {{ t("home.showcase.attendance.subtitle") }}
                      </p>
                    </div>

                    <div class="flex items-center gap-3">
                      <span class="text-xs font-medium tabular-nums text-primary">27 / 28</span>

                      <UProgress
                        :model-value="96"
                        size="sm"
                        class="w-24"
                      />
                    </div>
                  </div>

                  <ul class="flex-1 divide-y divide-default">
                    <li
                      v-for="row in registerRows"
                      :key="row.id"
                      class="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                    >
                      <div class="flex min-w-0 items-center gap-3">
                        <span class="flex size-7 shrink-0 items-center justify-center rounded-full border border-default bg-muted/50 text-xs font-semibold text-highlighted">
                          {{ row.initials }}
                        </span>

                        <div class="min-w-0">
                          <p class="truncate text-sm font-medium text-highlighted">
                            {{ row.name }}
                          </p>

                          <p class="truncate text-xs tabular-nums text-muted">
                            {{ row.code }}
                          </p>
                        </div>
                      </div>

                      <div class="flex shrink-0 items-center gap-3">
                        <UBadge
                          :label="row.status"
                          :color="row.color"
                          variant="subtle"
                          size="sm"
                        />

                        <span class="text-xs tabular-nums text-dimmed">{{ row.time }}</span>
                      </div>
                    </li>
                  </ul>
                </div>

                <!-- Fees view -->
                <div
                  v-else-if="activeTab === 'fees'"
                  key="fees"
                  class="flex flex-1 flex-col divide-y divide-default"
                >
                  <div class="space-y-3 p-5">
                    <div class="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <p class="text-sm font-semibold text-highlighted">
                          {{ t("home.showcase.fees.title") }}
                        </p>

                        <p class="text-xs text-muted">
                          {{ t("home.showcase.fees.subtitle") }}
                        </p>
                      </div>

                      <p class="text-sm font-semibold tabular-nums text-highlighted">
                        GHS 124,800 <span class="font-normal text-muted">/ GHS 145,000</span>
                      </p>
                    </div>

                    <UProgress
                      :model-value="86"
                      size="md"
                    />
                  </div>

                  <ul class="flex-1 divide-y divide-default">
                    <li
                      v-for="row in feeRows"
                      :key="row.id"
                      class="flex items-center justify-between gap-3 px-4 py-4 sm:px-5"
                    >
                      <div class="flex min-w-0 items-center gap-3">
                        <UIcon
                          name="i-lucide-receipt"
                          class="size-4 shrink-0 text-primary"
                        />

                        <div class="min-w-0">
                          <p class="truncate text-sm font-medium text-highlighted">
                            {{ row.learner }}
                          </p>

                          <p class="truncate text-xs tabular-nums text-muted">
                            {{ row.id }} · {{ row.className }}
                          </p>
                        </div>
                      </div>

                      <div class="flex shrink-0 items-center gap-3">
                        <span class="text-sm font-semibold tabular-nums text-highlighted">{{ row.amount }}</span>

                        <UBadge
                          :label="row.status"
                          :color="row.color"
                          variant="subtle"
                          size="sm"
                        />
                      </div>
                    </li>
                  </ul>
                </div>

                <!-- Family view -->
                <div
                  v-else
                  key="family"
                  class="flex flex-1 flex-col divide-y divide-default"
                >
                  <div class="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p class="text-sm font-semibold text-highlighted">
                        Ama Mensah
                      </p>

                      <p class="text-xs text-muted">
                        {{ t("home.showcase.family.subtitle") }}
                      </p>
                    </div>

                    <UBadge
                      :label="t('home.showcase.family.attendanceBadge')"
                      color="success"
                      variant="subtle"
                      size="sm"
                    />
                  </div>

                  <ul class="flex-1 divide-y divide-default">
                    <li
                      v-for="row in familyRows"
                      :key="row.key"
                      class="flex items-center gap-3 px-4 py-4 sm:px-5"
                    >
                      <UIcon
                        :name="row.icon"
                        class="size-4 shrink-0 text-primary"
                      />

                      <div class="min-w-0 flex-1">
                        <p class="truncate text-sm font-medium text-highlighted">
                          {{ row.title }}
                        </p>

                        <p class="truncate text-xs text-muted">
                          {{ row.subtitle }}
                        </p>
                      </div>

                      <div class="flex shrink-0 items-center gap-2.5">
                        <UBadge
                          :label="row.badge"
                          :color="row.badgeColor"
                          variant="subtle"
                          size="sm"
                          class="hidden sm:inline-flex"
                        />

                        <span class="text-xs tabular-nums text-dimmed">{{ row.time }}</span>
                      </div>
                    </li>
                  </ul>
                </div>
              </div>

              <!-- Right ink contextual panel -->
              <aside class="hidden flex-col justify-between gap-6 p-6 panel-ink xl:flex">
                <div class="relative space-y-2.5">
                  <DoodleSpark
                    variant="burst"
                    class="absolute -top-1 right-0 w-7 text-ink-accent opacity-80"
                  />

                  <p class="text-xs font-medium uppercase tracking-wider text-ink-accent">
                    {{ sideSummary.eyebrow }}
                  </p>

                  <p class="text-3xl font-semibold tabular-nums tracking-tight text-ink-highlighted">
                    {{ sideSummary.value }}
                  </p>

                  <p class="text-sm font-medium text-ink-highlighted">
                    {{ sideSummary.title }}
                  </p>

                  <p class="text-xs leading-relaxed text-ink-muted">
                    {{ sideSummary.description }}
                  </p>
                </div>

                <ul class="space-y-2 border-t border-ink-default pt-4 text-xs text-ink-default">
                  <li
                    v-for="bullet in sideSummary.bullets"
                    :key="bullet"
                    class="flex items-start gap-2"
                  >
                    <UIcon
                      name="i-lucide-check"
                      class="mt-0.5 size-3.5 shrink-0 text-ink-accent"
                    />

                    <span>{{ bullet }}</span>
                  </li>
                </ul>
              </aside>
            </div>
          </div>
        </div>
      </div>
    </UContainer>
  </section>
</template>
