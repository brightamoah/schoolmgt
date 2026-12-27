<script lang="ts" setup>
import type { AbsenceFilter, AbsenceListResponse, AbsenceRequest, Institution } from "@athena/contracts";
import type { SelectMenuItem, TableColumn } from "@nuxt/ui";
import { absenceFilterSchema } from "@athena/contracts";

const { institution } = defineProps<{ institution: Institution }>();

const { t, locale } = useI18n();
const { can } = usePermissions();
const { run, pending } = useApiAction();

const PAGE_SIZE = 20;
const canDecide = computed<boolean>(() => can("attendance.take") || can("attendance.manage"));
const filter = ref<AbsenceFilter>("pending");
const page = ref<number>(1);
watch(filter, () => {
  page.value = 1;
});

const { data, status, error, refresh } = useFetch<AbsenceListResponse>("/api/attendance/absences", {
  method: "GET",
  key: () => `attendance-absences-${institution.id}-${filter.value}-${page.value}`,
  query: {
    institution_id: institution.id,
    status: filter,
    page,
    page_size: PAGE_SIZE,
  },
  lazy: true,
});
const rows = computed<AbsenceRequest[]>(() => data.value?.data ?? []);

const filterItems = computed<SelectMenuItem[]>(() =>
  absenceFilterSchema.options.map(value => ({
    label: t(`attendance.absences.filters.${value}`),
    value,
  })));
const columns = computed<TableColumn<AbsenceRequest>[]>(() => [
  {
    accessorKey: "learner_name",
    header: t("attendance.absences.learner"),
  },
  {
    id: "days",
    header: t("attendance.absences.days"),
  },
  {
    id: "reason",
    header: t("attendance.register.reason"),
  },
  {
    id: "status",
    header: t("common.status"),
  },
]);

const open = ref<boolean>(false);
const chosen = ref<AbsenceRequest | null>(null);
const note = ref<string>("");
function show(_event: Event, row: { original: AbsenceRequest }) {
  chosen.value = row.original;
  note.value = "";
  open.value = true;
}

async function decide(decision: "approved" | "declined") {
  const request = chosen.value;
  if (!request) return;
  const result = await run(() => $fetch(`/api/attendance/absences/${request.id}`, {
    method: "PUT",
    body: { institution_id: institution.id, decision, note: note.value },
  }));
  if (!result) return;
  open.value = false;
  await refresh();
}
</script>

<template>
  <div class="space-y-5">
    <USelectMenu
      v-model="filter"
      :items="filterItems"
      value-key="value"
      :search-input="false"
      :aria-label="t('common.status')"
      class="w-full sm:w-52"
    />

    <AppLoadError
      v-if="error"
      :title="t('attendance.absences.loadError')"
      :error="error"
      @retry="refresh()"
    />

    <SettingsSkeleton
      v-else-if="!data"
      :rows="4"
    />

    <AppDataTable
      v-else
      v-model:page="page"
      :data="rows"
      :columns="columns"
      :loading="status === 'pending'"
      :total="data.meta.total"
      :page-size="PAGE_SIZE"
      @select="show"
    >
      <template #empty>
        <UEmpty
          variant="naked"
          :title="t('attendance.absences.empty.title')"
          :description="t('attendance.absences.empty.description')"
        />
      </template>

      <template #learner_name-cell="{ row }">
        <span class="block truncate font-medium text-highlighted">{{ row.original.learner_name }}</span>

        <span class="block truncate text-xs text-muted">
          {{ [row.original.admission_number, row.original.class_name].filter(Boolean).join(" · ") }}
        </span>
      </template>

      <template #days-cell="{ row }">
        {{ absenceDays(row.original, locale) }}
      </template>

      <template #reason-cell="{ row }">
        {{ t(`attendance.reasons.${row.original.reason}`) }}
      </template>

      <template #status-cell="{ row }">
        <UBadge
          :label="t(`attendance.absences.statuses.${row.original.status}`)"
          :color="absenceStatusColor[row.original.status]"
          variant="subtle"
        />
      </template>
    </AppDataTable>

    <USlideover
      v-model:open="open"
      :title="chosen?.learner_name"
      :description="chosen ? absenceDays(chosen, locale) : ''"
    >
      <template
        v-if="chosen"
        #body
      >
        <div class="space-y-6">
          <dl class="space-y-4 text-sm">
            <div>
              <dt class="text-muted">
                {{ t("attendance.register.reason") }}
              </dt>

              <dd class="font-medium text-highlighted">
                {{ t(`attendance.reasons.${chosen.reason}`) }}
              </dd>
            </div>

            <div v-if="chosen.note">
              <dt class="text-muted">
                {{ t("attendance.absences.message") }}
              </dt>

              <dd class="whitespace-pre-line text-default">
                {{ chosen.note }}
              </dd>
            </div>

            <div v-if="chosen.decision_note">
              <dt class="text-muted">
                {{ t("attendance.absences.answer") }}
              </dt>

              <dd class="whitespace-pre-line text-default">
                {{ chosen.decision_note }}
              </dd>
            </div>
          </dl>

          <UFormField
            v-if="canDecide && chosen.status === 'pending'"
            :label="t('attendance.absences.answer')"
          >
            <UTextarea
              v-model="note"
              :placeholder="t('placeholders.absenceAnswer')"
              :maxlength="300"
              :rows="3"
              class="w-full"
            />
          </UFormField>
        </div>
      </template>

      <template
        v-if="canDecide && chosen?.status === 'pending'"
        #footer
      >
        <div class="flex w-full justify-end gap-2">
          <UButton
            :label="t('attendance.absences.decline')"
            color="error"
            variant="outline"
            :disabled="pending"
            @click="decide('declined')"
          />

          <UButton
            :label="t('attendance.absences.approve')"
            icon="i-lucide-check"
            :loading="pending"
            @click="decide('approved')"
          />
        </div>
      </template>
    </USlideover>
  </div>
</template>
