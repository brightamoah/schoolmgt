<script lang="ts" setup>
import type { AttendanceDay, DayClass, Institution, RegisterSession, RegisterSummary } from "@athena/contracts";
import type { TableColumn } from "@nuxt/ui";
import { addDays, localDate } from "@athena/contracts";
import { UButton } from "#components";
import { withRegisterSummary } from "~/lib/device/registerChange";

const { institution } = defineProps<{
  institution: Institution;
}>();

const { t, locale } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();
const terms = useAcademicTerms();
const { can } = usePermissions();

/** The day lives in the URL so the register's back link and a refresh land on the same day. */
const date = computed<string | undefined>({
  get: () => (typeof route.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date)
    ? route.query.date
    : undefined),
  set: (value) => {
    void router.replace({
      query: { ...route.query, date: value || undefined },
    });
  },
});

// Known without waiting for the day, so people can keep turning days while one loads.
const today = localDate(institution.timezone);
const shownDate = computed<string>(() => date.value ?? today);

const { data, status, error, refresh } = useCachedFetch<{ data: AttendanceDay }>("/api/attendance/day", {
  key: () => `attendance-day-${institution.id}-${shownDate.value}`,
  query: { institution_id: institution.id, date: shownDate },
});

const day = computed<AttendanceDay | null>(() => data.value?.data ?? null);
const loading = computed<boolean>(() => status.value === "pending" && !day.value);
const isToday = computed<boolean>(() => shownDate.value === today);
const seesAll = computed<boolean>(() => can("attendance.manage") || can("attendance.view"));

function shift(days: number) {
  const next = addDays(shownDate.value, days);
  date.value = next >= today
    ? undefined
    : next;
}

function onDateInput(value: unknown) {
  if (typeof value === "string" && value) date.value = value;
}

/** Registers of the day, summed over every class shown. */
const totals = computed(() => {
  const registers = day.value?.classes.flatMap(item =>
    item.registers.map(register => registerOf(item, register.session)!)) ?? [];
  return {
    submitted: registers.filter(register => register.status === "submitted").length,
    total: registers.length,
    attended: registers.reduce((sum, register) => sum + register.attended, 0),
    late: registers.reduce((sum, register) => sum + register.late, 0),
    away: registers.reduce((sum, register) => sum + register.absent + register.authorised, 0),
  };
});

const stats = computed(() => [
  {
    key: "registers",
    label: t("attendance.day.registers"),
    value: t("attendance.day.registersValue", { submitted: totals.value.submitted, total: totals.value.total }),
    icon: "i-lucide-clipboard-check",
    color: "text-primary",
  },
  {
    key: "attended",
    label: t("attendance.day.attended"),
    value: totals.value.attended,
    icon: "i-lucide-check",
    color: "text-success",
  },
  {
    key: "late",
    label: t("attendance.statuses.late"),
    value: totals.value.late,
    icon: "i-lucide-clock-alert",
    color: "text-warning",
  },
  {
    key: "away",
    label: t("attendance.day.away"),
    value: totals.value.away,
    icon: "i-lucide-user-x",
    color: "text-error",
  },
]);

const sessions = computed<RegisterSession[]>(() => day.value?.sessions ?? ["daily"]);

const columns = computed<TableColumn<DayClass>[]>(() => [
  {
    id: "class",
    accessorFn: row => row.name,
    header: createSortableHeader(terms.value.class, UButton, { size: "sm" }),
  },
  ...sessions.value.map(session => ({
    id: session,
    header: sessions.value.length > 1
      ? t(`attendance.sessions.${session}`)
      : t("attendance.day.register"),
  })),
]);

const { changes, queuedRegister } = useOffline();

// A change that is gone has reached the server, so this list is old.
watch(() => changes.value.length, (count, before) => {
  if (count < before) void refresh();
});

/** What this person saved here and the server does not have yet. */
function unsent(item: DayClass, session: RegisterSession) {
  return queuedRegister({ class_group_id: item.class_group_id, date: shownDate.value, session });
}

function registerOf(item: DayClass, session: RegisterSession): RegisterSummary | undefined {
  const register = item.registers.find(candidate => candidate.session === session);
  const change = unsent(item, session);
  return register && change?.state === "waiting"
    ? withRegisterSummary(register, change.payload)
    : register;
}

function registerLink(item: DayClass, session: RegisterSession) {
  return localePath({
    path: "/attendance/register",
    query: { class: item.class_group_id, date: day.value?.date, session },
  });
}

/** The first register still to submit, else the first of the day. */
function openRegister(_event: Event, row: { original: DayClass }) {
  const session = sessions.value.find(item => registerOf(row.original, item)?.status !== "submitted") ?? sessions.value[0];
  if (session) void navigateTo(registerLink(row.original, session));
}

type RegisterAction = { label: string; primary: boolean };

function action(item: DayClass, session: RegisterSession): RegisterAction {
  const register = registerOf(item, session);
  const canWrite = Boolean(day.value?.editable) && (can("attendance.manage") || item.is_my_class);
  if (!canWrite || register?.status === "submitted") {
    return {
      label: t("attendance.day.view"),
      primary: false,
    };
  }
  if (register?.status === "draft") {
    return {
      label: t("attendance.day.continue"),
      primary: true,
    };
  }
  return {
    label: t("attendance.day.take"),
    primary: true,
  };
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <UFieldGroup>
          <UButton
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="outline"
            :aria-label="t('attendance.day.previous')"
            @click="shift(-1)"
          />

          <div class="w-44">
            <FormDatePicker
              :model-value="shownDate"
              :max="today"
              :aria-label="t('attendance.day.date')"
              @update:model-value="onDateInput"
            />
          </div>

          <UButton
            icon="i-lucide-chevron-right"
            color="neutral"
            variant="outline"
            :aria-label="t('attendance.day.next')"
            :disabled="isToday"
            @click="shift(1)"
          />
        </UFieldGroup>

        <UButton
          v-if="!isToday"
          :label="t('attendance.day.today')"
          color="neutral"
          variant="ghost"
          @click="date = undefined"
        />
      </div>

      <p
        v-if="day"
        class="text-sm text-muted"
      >
        <span class="font-medium text-highlighted">{{ formatDay(day.date, locale) }}</span>

        <template v-if="day.year">
          · {{ day.period?.name ?? day.year.name }}
        </template>
      </p>
    </div>

    <OfflinePinHint />

    <div v-auto-animate>
      <SettingsSkeleton
        v-if="loading"
        key="loading"
        :rows="4"
      />

      <AppLoadError
        v-else-if="error"
        key="error"
        :title="t('attendance.loadError')"
        :error="error"
        @retry="refresh()"
      />

      <AppEmpty
        v-else-if="day && !day.year"
        key="no-year"
        icon="i-lucide-calendar-range"
        :title="t('attendance.day.noYear.title')"
        :description="t('attendance.day.noYear.description')"
        :actions="can('academics.manage')
          ? [{ label: t('attendance.day.noYear.action'), to: localePath('/academics'), icon: 'i-lucide-calendar-range' }]
          : []"
        class="surface py-16"
      />

      <AppEmpty
        v-else-if="day && day.classes.length === 0"
        key="no-classes"
        icon="i-lucide-clipboard-check"
        :title="seesAll
          ? t('attendance.day.noClasses.title', { classes: terms.classes.toLowerCase() })
          : t('attendance.day.notAssigned.title', { classes: terms.classes.toLowerCase() })"
        :description="seesAll
          ? t('attendance.day.noClasses.description', { classes: terms.classes.toLowerCase() })
          : t('attendance.day.notAssigned.description')"
        :actions="can('academics.manage')
          ? [{ label: t('attendance.day.noClasses.action', { classes: terms.classes }), to: localePath('/academics/classes'), icon: 'i-lucide-users-round' }]
          : []"
        class="surface py-16"
      />

      <div
        v-else-if="day"
        key="content"
        class="space-y-6"
      >
        <UAlert
          v-if="!day.school_day"
          color="neutral"
          variant="subtle"
          icon="i-lucide-calendar-off"
          :title="t(`attendance.day.closed.${day.closure ?? 'weekend'}`)"
        />

        <dl class="surface grid grid-cols-2 overflow-hidden rounded-xl lg:grid-cols-4 lg:divide-x lg:divide-default">
          <div
            v-for="(stat, index) in stats"
            :key="stat.key"
            class="animate-rise space-y-1 p-5"
            :style="{ '--delay': index }"
          >
            <dt class="flex items-center gap-2 text-sm text-muted">
              <UIcon
                :name="stat.icon"
                class="size-4"
                :class="[stat.color]"
              />
              {{ stat.label }}
            </dt>

            <dd class="text-2xl font-semibold tracking-tight text-highlighted tabular-nums">
              {{ stat.value }}
            </dd>
          </div>
        </dl>

        <AppDataTable
          :data="day.classes"
          :columns="columns"
          @select="openRegister"
        >
          <template #class-cell="{ row }">
            <div class="min-w-40">
              <p class="flex flex-wrap items-center gap-2 font-medium text-highlighted">
                {{ row.original.name }}
                <UBadge
                  v-if="row.original.is_my_class && seesAll"
                  :label="t('attendance.day.mine')"
                  color="primary"
                  variant="subtle"
                  size="sm"
                />
              </p>

              <p
                v-if="row.original.level_name"
                class="text-sm text-muted"
              >
                {{ row.original.level_name }}
              </p>
            </div>
          </template>

          <template
            v-for="session in sessions"
            :key="session"
            #[`${session}-cell`]="{ row }"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <AttendanceRegisterState
                v-if="registerOf(row.original, session)"
                :register="registerOf(row.original, session)!"
              />

              <UBadge
                v-if="unsent(row.original, session)"
                :label="t(unsentUi[unsent(row.original, session)!.state].label)"
                :color="unsentUi[unsent(row.original, session)!.state].color"
                variant="subtle"
                size="sm"
              />

              <UButton
                :label="action(row.original, session).label"
                :to="registerLink(row.original, session)"
                :variant="action(row.original, session).primary ? 'soft' : 'ghost'"
                :color="action(row.original, session).primary ? 'primary' : 'neutral'"
                size="sm"
                trailing-icon="i-lucide-arrow-right"
              />
            </div>
          </template>
        </AppDataTable>
      </div>
    </div>
  </div>
</template>
