<script lang="ts" setup>
import type { AccountSessionItem, DashboardCard } from "@athena/contracts";
import type { SummaryItem } from "~/components/dashboard/summary.vue";
import { dashboardCardSchema } from "@athena/contracts";

interface KpiTile {
  key: string;
  label: string;
  value: string;
  meta: string;
  icon: string;
  to: string;
  tone?: "success" | "warning";
  loading: boolean;
}

interface ReadinessItem {
  key: string;
  label: string;
  status: string;
  done: boolean;
  to: string;
}

definePageMeta({
  pageHeading: false,
  layout: "dashboard",
  middleware: ["auth", "family-home"],
  pageTitle: "admin.dashboard.title",
  pageWidth: "xl",
});

const { t, locale, locales } = useI18n();
const localePath = useLocalePath();
const terms = useAcademicTerms();
const { user } = useUserSession();
const { isAdmin } = usePortalNavigation();
const { can } = usePermissions();
const { institutions, current: currentSchool, showsAll } = useCurrentInstitution();
const { name: tenantName, host: tenantHost } = useTenant();

const canViewAcademics = computed<boolean>(() => can("academics.view"));
const canViewLearners = computed<boolean>(() => can("learners.view"));
const canViewPeople = computed<boolean>(() => can("people.view"));
const canManagePeople = computed<boolean>(() => can("people.manage"));
const { uses } = useModules();
const canUseAttendance = computed<boolean>(() =>
  uses("attendance") && (can("attendance.take") || can("attendance.view") || can("attendance.manage")));

const { data: dashboard, loading } = provideDashboard();

const firstName = computed<string>(() => user.value?.name?.split(/\s+/)[0] ?? "");

const {
  greeting,
  imageAlt,
  dayNightImageUrlLight,
  dayNightImageUrlDark,
} = useGreetings({
  name: firstName,
  timeZone: () => currentSchool.value?.timezone,
});

const activeTermLine = computed<string>(() => {
  const year = dashboard.value?.school?.academics?.active_year;
  if (!year) return "";
  return year.current_period
    ? `${year.name} · ${year.current_period}`
    : year.name;
});

function languageName(code: string): string {
  return locales.value.find(item => item.code === code)?.name ?? code;
}

const kpis = computed<KpiTile[]>(() => {
  const profileData = dashboard.value?.profile ?? null;
  const sessionList = dashboard.value?.devices ?? null;
  const mailSettings = dashboard.value?.mail ?? null;
  const day = dashboard.value?.school?.attendance?.day ?? null;
  const summary = dashboard.value?.school?.academics ?? null;
  const learners = dashboard.value?.school?.learners ?? null;
  const people = dashboard.value?.people ?? null;
  const pendingInvites = people?.pending_invitations ?? 0;
  const totalPeople = people
    ? people.staff + people.guardians + people.learners
    : 0;

  const registers = day?.classes.flatMap(item => item.registers) ?? [];
  const submitted = registers.filter(register => register.status === "submitted").length;
  const expected = registers.reduce((sum, register) => sum + register.expected, 0);
  const attended = registers.reduce((sum, register) => sum + register.attended, 0);
  const away = registers.reduce((sum, register) => sum + register.absent + register.authorised, 0);
  const rate = expected > 0
    ? `${((attended / expected) * 100).toFixed((attended / expected) * 100 % 1 === 0
      ? 0
      : 1)}%`
    : registers.length > 0
      ? `${submitted}/${registers.length}`
      : "—";

  const learnersTile: KpiTile = canViewLearners.value
    ? {
        key: "learners",
        label: t("learners.title"),
        value: String(learners?.active ?? 0),
        meta: t("admin.dashboard.kpis.learnersEnrolled", { count: learners?.enrolled ?? 0 }),
        icon: "i-lucide-backpack",
        to: localePath("/learners"),
        loading: loading.value,
      }
    : {
        key: "sessions",
        label: t("admin.dashboard.activeSessions"),
        value: String(sessionList?.length ?? 0),
        meta: t("admin.dashboard.sessionActive"),
        icon: "i-lucide-monitor-smartphone",
        to: localePath("/settings/security"),
        loading: loading.value,
      };

  const attendanceTile: KpiTile = canUseAttendance.value
    ? {
        key: "attendance",
        label: t("attendance.dashboard.title"),
        value: day && !day.school_day
          ? "—"
          : rate,
        meta: day && !day.school_day
          ? t("admin.dashboard.kpis.nonSchoolDay")
          : t("admin.dashboard.kpis.attendanceRegisters", { submitted, total: registers.length, away }),
        icon: "i-lucide-clipboard-check",
        tone: registers.length > 0 && submitted === registers.length
          ? "success"
          : undefined,
        to: localePath("/attendance"),
        loading: loading.value,
      }
    : {
        key: "verification",
        label: t("admin.dashboard.verificationLabel"),
        value: profileData?.email_verified
          ? t("settings.profile.verified")
          : t("settings.profile.unverified"),
        meta: profileData?.email ?? "",
        icon: "i-lucide-badge-check",
        tone: profileData?.email_verified ? "success" : "warning",
        to: localePath("/settings"),
        loading: loading.value,
      };

  const academicsTile: KpiTile = canViewAcademics.value
    ? {
        key: "academics",
        label: terms.value.classes,
        value: String(summary?.classes ?? 0),
        meta: t("admin.dashboard.kpis.academicMeta", {
          levels: summary?.levels ?? 0,
          courses: summary?.courses ?? 0,
        }),
        icon: "i-lucide-users-round",
        to: localePath("/academics/classes"),
        loading: loading.value,
      }
    : {
        key: "domain",
        label: t("admin.dashboard.domainLabel"),
        value: tenantHost.value || "—",
        meta: tenantName.value || t("app.name"),
        icon: "i-lucide-globe",
        to: localePath("/settings/institution"),
        loading: !tenantHost.value,
      };

  const peopleTile: KpiTile = canViewPeople.value
    ? {
        key: "people",
        label: t("admin.dashboard.kpis.peopleTitle"),
        value: String(totalPeople),
        meta: pendingInvites > 0
          ? t("admin.dashboard.kpis.pendingInvites", { count: pendingInvites }, pendingInvites)
          : t("admin.dashboard.kpis.allCaughtUp"),
        icon: "i-lucide-users",
        tone: pendingInvites > 0
          ? "warning"
          : "success",
        to: localePath("/people"),
        loading: loading.value,
      }
    : isAdmin.value
      ? {
          key: "mail",
          label: t("admin.dashboard.mailLabel"),
          value: mailSettings?.configured
            ? t("admin.dashboard.mailTenant")
            : t("admin.dashboard.mailDefault"),
          meta: mailSettings?.from_email ?? "",
          icon: "i-lucide-mail",
          tone: mailSettings?.configured ? "success" : "warning",
          to: localePath("/settings/email"),
          loading: loading.value,
        }
      : {
          key: "lastLogin",
          label: t("admin.dashboard.lastLoginLabel"),
          value: profileData?.last_login_at
            ? formatRelativeTime(profileData.last_login_at, locale.value)
            : "—",
          meta: tenantHost.value || "",
          icon: "i-lucide-clock",
          to: localePath("/settings/security"),
          loading: loading.value,
        };

  return [
    learnersTile,
    attendanceTile,
    academicsTile,
    peopleTile,
  ];
});

const accountItems = computed<SummaryItem[]>(() => {
  const data = dashboard.value?.profile ?? null;
  const count = dashboard.value?.devices?.length ?? 0;

  return [
    {
      key: "name",
      label: t("common.fullName"),
      value: data?.name ?? user.value?.name ?? "—",
    },
    {
      key: "email",
      label: t("common.email"),
      value: data?.email ?? user.value?.email ?? "—",
      status: data?.email_verified ? "success" : "warning",
    },
    {
      key: "lastLogin",
      label: t("settings.profile.lastLogin"),
      value: data?.last_login_at
        ? formatRelativeTime(data.last_login_at, locale.value)
        : "—",
    },
    {
      key: "sessions",
      label: t("admin.dashboard.activeSessions"),
      value: String(count),
    },
  ];
});

const institutionItems = computed<SummaryItem[]>(() => {
  const data = dashboard.value?.institution ?? null;
  const mailSettings = dashboard.value?.mail ?? null;

  return [
    {
      key: "address",
      label: t("admin.dashboard.domainLabel"),
      value: tenantHost.value || "—",
    },
    {
      key: "language",
      label: t("settings.institution.defaultLocale"),
      value: data
        ? languageName(data.default_locale)
        : "—",
    },
    {
      key: "timezone",
      label: t("settings.institution.timezone"),
      value: data?.timezone ?? "—",
    },
    {
      key: "signup",
      label: t("settings.institution.selfSignup"),
      value: data?.self_signup_enabled
        ? t("admin.dashboard.signupOpen")
        : t("admin.dashboard.signupClosed"),
    },
    {
      key: "mail",
      label: t("admin.dashboard.mailLabel"),
      value: mailSettings?.configured
        ? t("admin.dashboard.mailTenant")
        : t("admin.dashboard.mailDefault"),
      status: mailSettings?.configured ? "success" : "warning",
    },
  ];
});

const activeSessions = computed(() =>
  (dashboard.value?.devices ?? []).map((session: AccountSessionItem) => {
    const device = describeDevice(session.user_agent);
    const name = [device.browser, device.os].filter(Boolean).join(" · ");

    return {
      ...session,
      device,
      name: name || t("settings.sessions.unknownDevice"),
      lastSeen: formatRelativeTime(session.last_seen_at, locale.value),
    };
  }),
);

const domains = computed(() => dashboard.value?.institution?.domains ?? []);

const readinessItems = computed<ReadinessItem[]>(() => {
  const profileData = dashboard.value?.profile ?? null;
  const institutionData = dashboard.value?.institution ?? null;
  const mailSettings = dashboard.value?.mail ?? null;
  const hasVerifiedDomain = Boolean(institutionData?.domains.some(domain => domain.verified));
  const hasSession = (dashboard.value?.devices?.length ?? 0) > 0;

  return [
    {
      key: "emailVerified",
      label: t("admin.dashboard.readiness.emailVerified"),
      status: profileData?.email_verified
        ? t("admin.dashboard.readiness.done")
        : t("admin.dashboard.readiness.pending"),
      done: Boolean(profileData?.email_verified),
      to: localePath("/settings"),
    },
    {
      key: "sessionActive",
      label: t("admin.dashboard.readiness.sessionActive"),
      status: hasSession
        ? t("admin.dashboard.readiness.done")
        : t("admin.dashboard.readiness.pending"),
      done: hasSession,
      to: localePath("/settings/security"),
    },
    ...(isAdmin.value
      ? [
          {
            key: "customMail",
            label: t("admin.dashboard.readiness.customMail"),
            status: mailSettings?.configured
              ? t("admin.dashboard.readiness.done")
              : t("admin.dashboard.readiness.actionNeeded"),
            done: Boolean(mailSettings?.configured),
            to: localePath("/settings/email"),
          },
          {
            key: "verifiedDomain",
            label: t("admin.dashboard.readiness.verifiedDomain"),
            status: hasVerifiedDomain
              ? t("admin.dashboard.readiness.done")
              : t("admin.dashboard.readiness.pending"),
            done: hasVerifiedDomain,
            to: localePath("/settings/institution"),
          },
          {
            key: "signupPolicy",
            label: t("admin.dashboard.readiness.signupPolicy"),
            status: institutionData?.self_signup_enabled
              ? t("admin.dashboard.signupOpen")
              : t("admin.dashboard.signupClosed"),
            done: Boolean(institutionData),
            to: localePath("/settings/institution"),
          },
        ]
      : []),
  ];
});

const readinessDone = computed<number>(() => readinessItems.value.filter(item => item.done).length);

const shortcuts = computed(() => {
  const candidates = [
    ...(canViewAcademics.value
      ? [
          { key: "academics", icon: "i-lucide-graduation-cap", path: "/academics" },
        ]
      : []),
    ...(canViewPeople.value
      ? [
          { key: "people", icon: "i-lucide-users", path: "/people" },
        ]
      : []),
    ...(canViewLearners.value
      ? [
          { key: "learners", icon: "i-lucide-backpack", path: "/learners" },
        ]
      : []),
    ...(canUseAttendance.value
      ? [
          { key: "attendance", icon: "i-lucide-clipboard-check", path: "/attendance" },
        ]
      : []),
    { key: "security", icon: "i-lucide-shield", path: "/settings/security" },
    { key: "preferences", icon: "i-lucide-sliders-horizontal", path: "/settings/preferences" },
    isAdmin.value
      ? { key: "email", icon: "i-lucide-mail", path: "/settings/email" }
      : { key: "profile", icon: "i-lucide-user-round", path: "/settings" },
    { key: "help", icon: "i-lucide-life-buoy", path: "/help" },
  ];

  return candidates.slice(0, 4).map(item => ({
    ...item,
    to: localePath(item.path),
    title: t(`admin.dashboard.shortcuts.${item.key}.title`),
    description: t(`admin.dashboard.shortcuts.${item.key}.description`),
  }));
});

const arranging = ref<boolean>(false);
/** Every individual card this person has in this school; the board puts them in their own order. */
const available = computed<DashboardCard[]>(() => {
  const showAttendanceCharts = canUseAttendance.value && Boolean(dashboard.value?.school?.attendance?.day.year);
  const showLearnerCharts = canViewLearners.value && Boolean(dashboard.value?.school?.learners);
  const shown: Record<DashboardCard, boolean> = {
    kpis: true,
    fees: (dashboard.value?.school?.finance?.billed_minor ?? 0) > 0,
    chartTrend: loading.value || showAttendanceCharts,
    chartCommunity: canViewPeople.value && (loading.value || Boolean(dashboard.value?.people)),
    chartAttendanceByClass: !loading.value && showAttendanceCharts,
    chartLevels: loading.value || showLearnerCharts,
    chartSex: loading.value || showLearnerCharts,
    attendance: canUseAttendance.value,
    birthdays: loading.value || Boolean(dashboard.value?.birthdays),
    academics: canViewAcademics.value,
    setup: isAdmin.value,
    people: canViewPeople.value,
    schools: institutions.value.length > 0,
    account: true,
    institution: isAdmin.value,
    readiness: true,
    devices: true,
    domains: isAdmin.value,
    shortcuts: true,
  };
  return dashboardCardSchema.options.filter(card => shown[card]);
});
</script>

<template>
  <div class="space-y-8">
    <!-- Top header bar -->
    <section class="flex flex-wrap justify-between items-end gap-4 animate-rise">
      <div class="flex flex-1 items-center gap-3.5 min-w-0">
        <DashboardSunMoon
          :day-night-image-url-light="dayNightImageUrlLight"
          :day-night-image-url-dark="dayNightImageUrlDark"
          :alt="imageAlt"
        />

        <div class="space-y-1 min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-medium text-muted text-xs">
            <template v-if="tenantName && (showsAll || currentSchool?.name)">
              <span class="hidden sm:inline">{{ tenantName }}</span>

              <span
                class="hidden sm:inline text-dimmed"
                aria-hidden="true"
              >·</span>
            </template>

            <span class="max-w-full truncate">
              {{ showsAll ? t('admin.dashboard.allSchools.title') : (currentSchool?.name || tenantName) }}
            </span>

            <template v-if="!showsAll && activeTermLine">
              <span
                class="text-dimmed"
                aria-hidden="true"
              >·</span>

              <span class="shrink-0 text-toned">{{ activeTermLine }}</span>
            </template>
          </div>

          <h1 class="font-semibold text-highlighted text-2xl sm:text-3xl tracking-tight">
            {{ greeting }}
          </h1>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <UButton
          v-if="!showsAll && !arranging"
          :label="t('dashboardLayout.arrange')"
          icon="i-lucide-layout-dashboard"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="arranging = true"
        />

        <UBadge
          v-if="user?.role"
          :label="t(`roles.${user.role}`)"
          color="neutral"
          variant="outline"
          size="lg"
        />

        <UButton
          v-if="canUseAttendance && !showsAll"
          :label="t('admin.dashboard.actions.takeAttendance')"
          :to="localePath('/attendance')"
          icon="i-lucide-clipboard-check"
          size="sm"
        />

        <UButton
          v-if="canManagePeople"
          :label="t('admin.dashboard.actions.invitePeople')"
          :to="localePath('/people/invitations')"
          icon="i-lucide-send"
          color="neutral"
          variant="outline"
          size="sm"
        />

        <UButton
          :label="t('nav.settings')"
          :to="localePath('/settings')"
          icon="i-lucide-settings"
          color="neutral"
          variant="outline"
          size="sm"
        />
      </div>
    </section>

    <DashboardAllSchools v-if="showsAll" />

    <DashboardBoard
      v-else
      v-model:arranging="arranging"
      :available="available"
      :saved="dashboard?.profile?.dashboard_layout"
      class="animate-rise"
      style="--delay: 1"
    >
      <template #kpis>
        <section class="gap-3 grid grid-cols-2 md:grid-cols-4">
          <ULink
            v-for="kpi in kpis"
            :key="kpi.key"
            :to="kpi.to"
            class="block space-y-1 p-3.5 sm:p-4 surface hover-lift"
          >
            <div class="flex justify-between items-center gap-2">
              <span class="font-medium text-muted text-xs truncate">
                {{ kpi.label }}
              </span>

              <UIcon
                :name="kpi.icon"
                class="size-4 shrink-0"
                :class="kpi.tone === 'success' ? 'text-success' : kpi.tone === 'warning' ? 'text-warning' : 'text-primary'"
              />
            </div>

            <USkeleton
              v-if="kpi.loading"
              class="w-16 h-7"
            />

            <p
              v-else
              class="font-semibold tabular-nums text-highlighted text-2xl truncate tracking-tight"
            >
              {{ kpi.value }}
            </p>

            <USkeleton
              v-if="kpi.loading"
              class="w-24 h-3.5"
            />

            <p
              v-else-if="kpi.meta"
              class="text-dimmed text-xs truncate"
            >
              {{ kpi.meta }}
            </p>
          </ULink>
        </section>
      </template>

      <template #fees>
        <section
          v-if="dashboard?.school?.finance && dashboard.school.finance.billed_minor > 0"
          class="space-y-4"
        >
          <div class="flex flex-wrap justify-between items-center gap-3">
            <h3 class="text-highlighted type-card-title">
              {{ t("nav.fees") }}
            </h3>

            <UButton
              :label="t('fees.overview.open')"
              :to="localePath('/fees')"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-arrow-right"
            />
          </div>

          <FeesSummary :summary="dashboard.school.finance" />
        </section>
      </template>

      <template #chartTrend>
        <DashboardAnalyticsCard kind="trend" />
      </template>

      <template #chartCommunity>
        <DashboardAnalyticsCard kind="community" />
      </template>

      <template #chartAttendanceByClass>
        <DashboardAnalyticsCard kind="byClass" />
      </template>

      <template #chartLevels>
        <DashboardAnalyticsCard kind="levels" />
      </template>

      <template #chartSex>
        <DashboardAnalyticsCard kind="sex" />
      </template>

      <template #attendance>
        <DashboardAttendanceToday />
      </template>

      <template #academics>
        <DashboardAcademicSnapshot />
      </template>

      <template #people>
        <DashboardPeoplePulse />
      </template>

      <template #account>
        <DashboardSummary
          :title="t('admin.dashboard.accountTitle')"
          :to="localePath('/settings')"
          :link-label="t('admin.dashboard.manage')"
          :items="accountItems"
          :loading="loading"
        />
      </template>

      <template #institution>
        <DashboardSummary
          v-if="isAdmin"
          :title="t('admin.dashboard.institutionTitle')"
          :to="localePath('/settings/institution')"
          :link-label="t('admin.dashboard.manage')"
          :items="institutionItems"
          :loading="loading"
        />
      </template>

      <template #birthdays>
        <DashboardBirthdays />
      </template>

      <template #setup>
        <DashboardSetupChecklist />
      </template>

      <template #schools>
        <DashboardSchoolsOverview />
      </template>

      <template #readiness>
        <section class="overflow-hidden surface">
          <header class="flex justify-between items-center gap-3 px-5 py-3.5 border-default border-b">
            <h3 class="font-semibold text-highlighted">
              {{ t("admin.dashboard.readinessTitle") }}
            </h3>

            <USkeleton
              v-if="loading"
              class="w-20 h-4"
            />

            <span
              v-else
              class="tabular-nums text-muted text-xs"
            >
              {{ t("admin.dashboard.readinessComplete", { done: readinessDone, total: readinessItems.length }) }}
            </span>
          </header>

          <div class="px-5 py-4 border-default border-b">
            <DoodleEditorialScene
              variant="workspace"
              class="mx-auto w-56 sm:w-64 text-muted"
            />
          </div>

          <ul
            v-if="loading"
            class="divide-y divide-default"
          >
            <li
              v-for="row in 4"
              :key="row"
              class="flex justify-between items-center gap-4 px-5 py-3.5"
            >
              <USkeleton class="w-44 h-4" />

              <USkeleton class="w-16 h-4" />
            </li>
          </ul>

          <ul
            v-else
            class="divide-y divide-default"
          >
            <li
              v-for="item in readinessItems"
              :key="item.key"
            >
              <ULink
                :to="item.to"
                class="group flex items-center gap-3 hover:bg-muted/40 px-5 py-3.5 transition-colors"
              >
                <UIcon
                  :name="item.done ? 'i-lucide-circle-check' : 'i-lucide-circle-alert'"
                  class="size-4 shrink-0"
                  :class="item.done ? 'text-success' : 'text-warning'"
                />

                <span class="flex-1 min-w-0 font-medium text-highlighted text-sm truncate">
                  {{ item.label }}
                </span>

                <span class="text-muted text-xs shrink-0">
                  {{ item.status }}
                </span>

                <UIcon
                  name="i-lucide-arrow-right"
                  class="size-4 text-dimmed group-hover:text-primary transition-[color,transform] group-hover:translate-x-0.5 shrink-0"
                />
              </ULink>
            </li>
          </ul>
        </section>
      </template>

      <template #devices>
        <section class="overflow-hidden surface">
          <header class="flex justify-between items-center gap-3 px-5 py-3.5 border-default border-b">
            <h3 class="font-semibold text-highlighted">
              {{ t("admin.dashboard.devicesTitle") }}
            </h3>

            <UButton
              :label="t('admin.dashboard.manage')"
              :to="localePath('/settings/security')"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-arrow-right"
              class="-me-2"
            />
          </header>

          <ul
            v-if="loading"
            class="divide-y divide-default"
          >
            <li
              v-for="row in 2"
              :key="row"
              class="flex items-center gap-4 px-5 py-4"
            >
              <USkeleton class="size-5 shrink-0" />

              <div class="flex-1 space-y-2">
                <USkeleton class="w-40 h-4" />

                <USkeleton class="w-56 h-3" />
              </div>
            </li>
          </ul>

          <ul
            v-else
            class="divide-y divide-default"
          >
            <li
              v-for="session in activeSessions"
              :key="session.id"
              class="flex flex-wrap items-center gap-3.5 hover:bg-muted/40 px-5 py-3.5 transition-colors"
            >
              <UIcon
                :name="session.device.icon"
                class="size-4 shrink-0"
                :class="session.current ? 'text-primary' : 'text-muted'"
              />

              <div class="flex-1 space-y-0.5 min-w-0">
                <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted text-sm">
                  <span class="truncate">
                    {{ session.name }}
                  </span>

                  <UBadge
                    v-if="session.current"
                    :label="t('settings.sessions.current')"
                    color="primary"
                    variant="subtle"
                    size="sm"
                  />
                </p>

                <p class="text-muted text-xs truncate">
                  {{ [session.ip, t("settings.sessions.lastActive", { time: session.lastSeen })].filter(Boolean).join(" · ") }}
                </p>
              </div>
            </li>
          </ul>
        </section>
      </template>

      <template #domains>
        <section
          v-if="isAdmin"
          class="overflow-hidden surface"
        >
          <header class="flex justify-between items-center gap-3 px-5 py-3.5 border-default border-b">
            <h3 class="font-semibold text-highlighted">
              {{ t("admin.dashboard.domainsTitle") }}
            </h3>

            <UButton
              :label="t('admin.dashboard.manage')"
              :to="localePath('/settings/institution')"
              color="neutral"
              variant="link"
              size="sm"
              trailing-icon="i-lucide-arrow-right"
              class="-me-2"
            />
          </header>

          <ul
            v-if="loading"
            class="divide-y divide-default"
          >
            <li
              v-for="row in 3"
              :key="row"
              class="flex justify-between items-center gap-3 px-5 py-3.5"
            >
              <USkeleton class="w-40 h-4" />

              <USkeleton class="w-16 h-5" />
            </li>
          </ul>

          <ul
            v-else
            class="divide-y divide-default"
          >
            <li
              v-for="domain in domains"
              :key="domain.host"
              class="flex flex-wrap items-center gap-2.5 hover:bg-muted/40 px-5 py-3.5 transition-colors"
            >
              <UIcon
                name="i-lucide-globe"
                class="size-4 text-primary shrink-0"
              />

              <span class="flex-1 min-w-0 text-highlighted text-sm truncate">
                {{ domain.host }}
              </span>

              <UBadge
                v-if="domain.is_primary"
                :label="t('settings.institution.primary')"
                color="primary"
                variant="subtle"
                size="sm"
              />

              <UBadge
                :label="domain.verified ? t('settings.institution.verified') : t('settings.institution.pending')"
                :color="domain.verified ? 'success' : 'warning'"
                variant="subtle"
                size="sm"
              />
            </li>

            <li
              v-if="domains.length === 0"
              class="px-5 py-4 text-muted text-sm"
            >
              {{ t("settings.institution.noDomains") }}
            </li>
          </ul>
        </section>
      </template>

      <template #shortcuts>
        <section class="space-y-4">
          <h3 class="text-highlighted type-card-title">
            {{ t("admin.dashboard.quickActions") }}
          </h3>

          <ul class="gap-4 grid sm:grid-cols-2 xl:grid-cols-4">
            <li
              v-for="shortcut in shortcuts"
              :key="shortcut.key"
            >
              <ULink
                :to="shortcut.to"
                class="group flex items-start gap-3.5 p-5 h-full surface hover-lift"
              >
                <UIcon
                  :name="shortcut.icon"
                  class="mt-0.5 size-5 text-primary shrink-0"
                />

                <span class="flex-1 space-y-0.5 min-w-0">
                  <span class="block font-semibold text-highlighted text-sm">
                    {{ shortcut.title }}
                  </span>

                  <span class="block text-muted text-xs leading-relaxed">
                    {{ shortcut.description }}
                  </span>
                </span>

                <UIcon
                  name="i-lucide-arrow-right"
                  class="mt-0.5 size-4 text-dimmed group-hover:text-primary transition-[color,transform] group-hover:translate-x-0.5 shrink-0"
                />
              </ULink>
            </li>
          </ul>
        </section>
      </template>
    </DashboardBoard>
  </div>
</template>
