<script lang="ts" setup>
type PreviewRole = "staff" | "families" | "learners";

interface PreviewMetric {
  key: string;
  label: string;
  value: string;
  meta: string;
}

interface PreviewRow {
  key: string;
  icon: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeColor: "success" | "primary" | "neutral" | "warning";
  time: string;
}

const { t } = useI18n();
const { name: tenantName, host: tenantHost } = useTenant();
const url = useRequestURL();

const activeRole = ref<PreviewRole>("staff");

const roleTabs = computed(() =>
  ([
    { key: "staff" as const, icon: "i-lucide-briefcase" },
    { key: "families" as const, icon: "i-lucide-users" },
    { key: "learners" as const, icon: "i-lucide-backpack" },
  ]).map(tab => ({
    ...tab,
    label: t(`home.preview.roles.${tab.key}`),
  })),
);

const sidebarItems = computed(() =>
  ([
    { key: "overview", icon: "i-lucide-layout-dashboard", active: true },
    { key: "classes", icon: "i-lucide-book-open", active: false },
    { key: "messages", icon: "i-lucide-message-square", active: false },
    { key: "settings", icon: "i-lucide-settings", active: false },
  ]).map(item => ({
    ...item,
    label: t(`home.preview.nav.${item.key}`),
  })),
);

const metricsByRole: Record<PreviewRole, Array<{ key: string; value: string }>> = {
  staff: [
    { key: "attendance", value: "98.4%" },
    { key: "activeClasses", value: "14" },
    { key: "openTasks", value: "3" },
  ],
  families: [
    { key: "attendance", value: "100%" },
    { key: "upcoming", value: "2" },
    { key: "unread", value: "1" },
  ],
  learners: [
    { key: "courses", value: "6" },
    { key: "dueSoon", value: "2" },
    { key: "standing", value: "A" },
  ],
};

const rowsByRole: Record<PreviewRole, Array<{
  key: string;
  icon: string;
  badgeColor: "success" | "primary" | "neutral" | "warning";
  time: string;
}>> = {
  staff: [
    {
      key: "morningRoll",
      icon: "i-lucide-clipboard-check",
      badgeColor: "success",
      time: "08:30",
    },
    {
      key: "termReports",
      icon: "i-lucide-file-text",
      badgeColor: "primary",
      time: "11:00",
    },
    {
      key: "parentMeeting",
      icon: "i-lucide-calendar",
      badgeColor: "neutral",
      time: "15:30",
    },
  ],
  families: [
    {
      key: "checkIn",
      icon: "i-lucide-circle-check",
      badgeColor: "success",
      time: "08:12",
    },
    {
      key: "weeklyNote",
      icon: "i-lucide-mail",
      badgeColor: "primary",
      time: "10:45",
    },
    {
      key: "feeReceipt",
      icon: "i-lucide-receipt",
      badgeColor: "neutral",
      time: "09:20",
    },
  ],
  learners: [
    {
      key: "nextClass",
      icon: "i-lucide-clock",
      badgeColor: "primary",
      time: "09:00",
    },
    {
      key: "assignment",
      icon: "i-lucide-notebook-pen",
      badgeColor: "warning",
      time: "14:00",
    },
    {
      key: "labResult",
      icon: "i-lucide-award",
      badgeColor: "success",
      time: "92%",
    },
  ],
};

const metrics = computed<PreviewMetric[]>(() =>
  metricsByRole[activeRole.value].map(item => ({
    key: item.key,
    value: item.value,
    label: t(`home.preview.data.${activeRole.value}.metrics.${item.key}.label`),
    meta: t(`home.preview.data.${activeRole.value}.metrics.${item.key}.meta`),
  })),
);

const rows = computed<PreviewRow[]>(() =>
  rowsByRole[activeRole.value].map(item => ({
    key: item.key,
    icon: item.icon,
    badgeColor: item.badgeColor,
    time: item.time,
    title: t(`home.preview.data.${activeRole.value}.rows.${item.key}.title`),
    subtitle: t(`home.preview.data.${activeRole.value}.rows.${item.key}.subtitle`),
    badge: t(`home.preview.data.${activeRole.value}.rows.${item.key}.badge`),
  })),
);

const displayHost = computed<string>(() => tenantHost.value || url.host);
const displayInstitution = computed<string>(() => tenantName.value || t("home.preview.sampleInstitution"));
</script>

<template>
  <div class="surface shadow-raised overflow-hidden rounded-2xl text-left">
    <div class="flex items-center justify-between gap-4 border-b border-default bg-muted/40 px-4 py-2.5">
      <div
        class="flex items-center gap-1.5"
        aria-hidden="true"
      >
        <span class="size-2.5 rounded-full bg-accented" />

        <span class="size-2.5 rounded-full bg-accented" />

        <span class="size-2.5 rounded-full bg-accented" />
      </div>

      <div class="flex min-w-0 items-center gap-1.5 rounded-md border border-default bg-default px-3 py-1 text-xs text-muted">
        <UIcon
          name="i-lucide-lock"
          class="size-3.5 shrink-0 text-primary"
        />

        <span class="truncate">
          {{ displayHost }}
        </span>
      </div>

      <div class="hidden items-center gap-1.5 text-xs text-muted sm:flex">
        <span class="size-1.5 rounded-full bg-primary" />

        <span>{{ t("home.preview.liveStatus") }}</span>
      </div>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default px-4 py-2.5">
      <div
        class="flex flex-wrap items-center gap-1"
        role="tablist"
        :aria-label="t('home.preview.switcherLabel')"
      >
        <UButton
          v-for="tab in roleTabs"
          :key="tab.key"
          :label="tab.label"
          :icon="tab.icon"
          :color="activeRole === tab.key ? 'primary' : 'neutral'"
          :variant="activeRole === tab.key ? 'soft' : 'ghost'"
          size="xs"
          role="tab"
          :aria-selected="activeRole === tab.key"
          @click="activeRole = tab.key"
        />
      </div>

      <div class="flex items-center gap-2 text-xs text-muted">
        <span class="truncate font-medium text-highlighted">
          {{ displayInstitution }}
        </span>

        <span
          class="text-dimmed"
          aria-hidden="true"
        >
          /
        </span>

        <span class="shrink-0">
          {{ t("home.preview.termLabel") }}
        </span>
      </div>
    </div>

    <div class="grid divide-y divide-default lg:grid-cols-[13rem_1fr] lg:divide-x lg:divide-y-0">
      <aside class="hidden flex-col gap-1 bg-muted/20 p-3 lg:flex">
        <div
          v-for="item in sidebarItems"
          :key="item.key"
          class="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm"
          :class="item.active ? 'bg-default font-medium text-highlighted shadow-xs ring ring-default' : 'text-muted'"
        >
          <UIcon
            :name="item.icon"
            class="size-4 shrink-0"
            :class="item.active ? 'text-primary' : 'text-dimmed'"
          />

          <span class="truncate">
            {{ item.label }}
          </span>
        </div>
      </aside>

      <div
        v-auto-animate
        class="min-w-0"
      >
        <div
          :key="activeRole"
          class="divide-y divide-default"
        >
          <div class="grid grid-cols-3 divide-x divide-default">
            <div
              v-for="metric in metrics"
              :key="metric.key"
              class="min-w-0 space-y-1 p-3 sm:p-5"
            >
              <p class="truncate text-xs text-muted">
                {{ metric.label }}
              </p>

              <p class="text-lg font-semibold tabular-nums tracking-tight text-highlighted sm:text-2xl">
                {{ metric.value }}
              </p>

              <p class="truncate text-xs text-primary">
                {{ metric.meta }}
              </p>
            </div>
          </div>

          <ul class="divide-y divide-default">
            <li
              v-for="row in rows"
              :key="row.key"
              class="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/35 sm:px-5"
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

              <div class="flex shrink-0 items-center gap-3">
                <UBadge
                  :label="row.badge"
                  :color="row.badgeColor"
                  variant="subtle"
                  size="sm"
                  class="hidden sm:inline-flex"
                />

                <span class="w-11 text-right text-xs tabular-nums text-dimmed">
                  {{ row.time }}
                </span>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
