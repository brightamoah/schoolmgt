<script lang="ts" setup>
import type { AcademicPeriod, AcademicYear, PeriodStatus } from "@athena/contracts";
import type { BadgeProps, DropdownMenuItem } from "@nuxt/ui";
import { hasBreak } from "@athena/contracts";

const { year, next = null, canManage } = defineProps<{
  year: AcademicYear;
  /** The year that follows, to show the vacation between the two. */
  next?: AcademicYear | null;
  canManage: boolean;
}>();

const emit = defineEmits<{
  updated: [year: AcademicYear];
  deleted: [];
  /** `addTerm` opens the form with another term in it. */
  edit: [addTerm: boolean];
}>();

const { t, locale } = useI18n();
const confirm = useConfirm();
const confirmSave = useConfirmSave();
const { run, pending } = useApiAction();
const { breakLabel, yearBreakLabel } = usePeriodBreaks();

const yearBreak = computed<string | null>(() => {
  const last = year.periods.at(-1);
  const first = next?.periods[0] ?? next;
  return next && first && last && last.ends_on < first.starts_on
    ? yearBreakLabel(last, first, next.name)
    : null;
});

const STATUS_COLOR: Record<PeriodStatus, BadgeProps["color"]> = {
  planned: "neutral",
  active: "success",
  closed: "neutral",
};

function dates(start: string, end: string): string {
  return t("academics.years.dates", {
    start: formatDay(start, locale.value),
    end: formatDay(end, locale.value),
  });
}

/** The dates the terms really cover, when that is not the whole year. */
const termDates = computed<{ starts_on: string; ends_on: string } | null>(() => {
  const first = year.periods[0];
  const last = year.periods.at(-1);
  if (!first || !last) return null;
  return first.starts_on === year.starts_on && last.ends_on === year.ends_on
    ? null
    : { starts_on: first.starts_on, ends_on: last.ends_on };
});

async function matchTermDates() {
  if (!termDates.value || !(await confirmSave(year.name, [
    {
      label: t("academics.years.title"),
      value: dates(termDates.value.starts_on, termDates.value.ends_on),
    },
  ]))) {
    return;
  }
  const result = await run(() => $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}`, {
    method: "PUT",
    body: { name: year.name, ...termDates.value },
  }));
  if (result) emit("updated", result.data);
}

async function changeYearStatus(status: "active" | "closed") {
  const copy = status === "active"
    ? t("academics.years.activateConfirm.title", { name: year.name })
    : t("academics.years.closeConfirm.title", { name: year.name });
  const description = status === "active"
    ? t("academics.years.activateConfirm.description")
    : t("academics.years.closeConfirm.description");

  const confirmed = await confirm({
    type: status === "closed"
      ? "warning"
      : "confirm",
    title: copy,
    description,
    confirmLabel: status === "active"
      ? t("academics.years.activate")
      : t("academics.years.close"),
  });
  if (!confirmed) return;

  const result = await run(() => $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}/status`, {
    method: "POST",
    body: { status },
  }));
  if (result) emit("updated", result.data);
}

async function deleteYear() {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.years.deleteConfirm.title", { name: year.name }),
    description: t("academics.years.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  const result = await run(() => $fetch(`/api/academics/years/${year.id}`, { method: "DELETE" }));
  if (result) emit("deleted");
}

async function changePeriodStatus(period: AcademicPeriod, status: "active" | "closed") {
  const confirmed = await confirm({
    type: status === "closed"
      ? "warning"
      : "confirm",
    title: t(`confirm.period.${status}.title`, { name: period.name }),
    description: t(`confirm.period.${status}.description`),
    confirmLabel: t(`confirm.period.${status}.action`),
  });
  if (!confirmed) return;

  const result = await run(() => $fetch<{ data: AcademicYear }>(`/api/academics/years/${year.id}/periods/${period.id}/status`, {
    method: "POST",
    body: { status },
  }));
  if (result) emit("updated", result.data);
}

async function deletePeriod(period: AcademicPeriod) {
  const confirmed = await confirm({
    type: "delete",
    title: t("academics.periods.deleteConfirm.title", { name: period.name }),
    description: t("academics.periods.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;

  const result = await run(() => $fetch(`/api/academics/years/${year.id}/periods/${period.id}`, { method: "DELETE" }));
  if (result) {
    emit("updated", {
      ...year,
      periods: year.periods.filter(item => item.id !== period.id),
    });
  }
}

const yearActions = computed<DropdownMenuItem[][]>(() => {
  const main: DropdownMenuItem[] = [];
  if (year.status !== "closed") {
    main.push({
      label: t("common.edit"),
      icon: "i-lucide-pencil",
      onSelect: () => emit("edit", false),
    });
    main.push({
      label: t("academics.periods.add"),
      icon: "i-lucide-plus",
      onSelect: () => emit("edit", true),
    });
  }
  if (year.status === "planned") {
    main.push({
      label: t("academics.years.activate"),
      icon: "i-lucide-circle-play",
      onSelect: () => changeYearStatus("active"),
    });
  }
  if (year.status === "active") {
    main.push({
      label: t("academics.years.close"),
      icon: "i-lucide-lock",
      onSelect: () => changeYearStatus("closed"),
    });
  }
  const danger: DropdownMenuItem[] = year.status === "planned" && year.class_count === 0
    ? [
        {
          label: t("academics.years.delete"),
          icon: "i-lucide-trash-2",
          color: "error",
          onSelect: deleteYear,
        },
      ]
    : [];
  return [main, danger].filter(group => group.length > 0);
});

function periodActions(period: AcademicPeriod): DropdownMenuItem[][] {
  if (year.status === "closed") return [];
  const main: DropdownMenuItem[] = [
    {
      label: t("common.edit"),
      icon: "i-lucide-pencil",
      onSelect: () => emit("edit", false),
    },
  ];
  if (period.status === "planned" && year.status === "active") {
    main.push({
      label: t("academics.periods.activate"),
      icon: "i-lucide-circle-play",
      onSelect: () => changePeriodStatus(period, "active"),
    });
  }
  if (period.status === "active") {
    main.push({
      label: t("academics.periods.close"),
      icon: "i-lucide-lock",
      onSelect: () => changePeriodStatus(period, "closed"),
    });
  }
  const danger: DropdownMenuItem[] = period.status === "planned"
    ? [
        {
          label: t("common.delete"),
          icon: "i-lucide-trash-2",
          color: "error",
          onSelect: () => deletePeriod(period),
        },
      ]
    : [];
  return [main, danger].filter(group => group.length > 0);
}
</script>

<template>
  <article
    class="surface overflow-hidden"
    :class="{ 'ring-primary/40': year.status === 'active' }"
  >
    <header class="flex flex-wrap items-start justify-between gap-4 p-5">
      <div class="space-y-1">
        <div class="flex items-center gap-2.5">
          <h3 class="text-base font-semibold tracking-tight text-highlighted">
            {{ year.name }}
          </h3>

          <UBadge
            :label="t(`academics.periodStatus.${year.status}`)"
            :color="STATUS_COLOR[year.status]"
            variant="subtle"
            size="sm"
          />
        </div>

        <p class="text-sm text-muted">
          {{ dates(year.starts_on, year.ends_on) }}
          <span class="mx-1.5 text-dimmed">·</span>
          {{ t("academics.years.classCount", { count: year.class_count }) }}
        </p>
      </div>

      <UDropdownMenu
        v-if="canManage && yearActions.length > 0"
        :items="yearActions"
        :content="{ align: 'end' }"
      >
        <UButton
          icon="i-lucide-ellipsis"
          color="neutral"
          variant="ghost"
          :aria-label="t('common.more')"
        />
      </UDropdownMenu>
    </header>

    <div
      v-if="termDates"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-default bg-muted px-5 py-3"
    >
      <p class="flex max-w-2xl items-start gap-2 text-sm text-pretty text-toned">
        <UIcon
          name="i-lucide-info"
          class="mt-0.5 size-4 shrink-0 text-info"
        />
        {{ t("academics.years.outside.description", {
          year: dates(year.starts_on, year.ends_on),
          terms: dates(termDates.starts_on, termDates.ends_on),
        }) }}
      </p>

      <UButton
        v-if="canManage && year.status !== 'closed'"
        :label="t('academics.years.outside.action')"
        icon="i-lucide-calendar-check"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="pending"
        @click="matchTermDates"
      />
    </div>

    <ul
      v-auto-animate
      class="divide-y divide-default border-t border-default"
    >
      <template
        v-for="(period, index) in year.periods"
        :key="period.id"
      >
        <li
          v-if="index > 0"
          class="flex items-center gap-2 px-5 py-2 text-xs text-muted"
        >
          <UIcon
            :name="hasBreak(year.periods[index - 1]!, period) ? 'i-lucide-luggage' : 'i-lucide-triangle-alert'"
            class="size-4"
            :class="hasBreak(year.periods[index - 1]!, period) ? 'text-primary' : 'text-warning'"
          />
          {{ breakLabel(year.periods[index - 1]!, period) }}
        </li>

        <li class="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[12rem_1fr_auto_auto]">
          <div class="min-w-0">
            <p class="truncate text-sm font-medium text-highlighted">
              {{ period.name }}
            </p>

            <p class="text-xs text-muted sm:hidden">
              {{ dates(period.starts_on, period.ends_on) }}
            </p>
          </div>

          <p class="hidden text-sm text-muted sm:block">
            {{ dates(period.starts_on, period.ends_on) }}
          </p>

          <UBadge
            :label="t(`academics.periodStatus.${period.status}`)"
            :color="STATUS_COLOR[period.status]"
            variant="subtle"
            size="sm"
            class="justify-self-end"
          />

          <UDropdownMenu
            v-if="canManage && periodActions(period).length > 0"
            :items="periodActions(period)"
            :content="{ align: 'end' }"
          >
            <UButton
              icon="i-lucide-ellipsis"
              color="neutral"
              variant="ghost"
              size="sm"
              :aria-label="t('common.more')"
            />
          </UDropdownMenu>

          <span
            v-else
            class="hidden sm:block"
          />
        </li>
      </template>

      <li v-if="year.periods.length === 0">
        <AppEmpty
          size="sm"
          icon="i-lucide-calendar-plus"
          :title="t('academics.periods.empty')"
          :description="t('academics.periods.emptyHint')"
          :actions="canManage && year.status !== 'closed'
            ? [{ label: t('academics.periods.plan'), icon: 'i-lucide-calendar-plus', onClick: () => emit('edit', true) }]
            : []"
          class="px-5 py-6"
        />
      </li>

      <li
        v-if="yearBreak"
        class="flex items-center gap-2 px-5 py-2 text-xs text-muted"
      >
        <UIcon
          name="i-lucide-luggage"
          class="size-4 text-primary"
        />
        {{ yearBreak }}
      </li>
    </ul>
  </article>
</template>
