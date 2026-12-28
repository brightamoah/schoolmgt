<script lang="ts" setup>
import type { FeeAudience, FeeStructure, Institution } from "@athena/contracts";

const { structure, institution, levels, canManage = false } = defineProps<{
  structure: FeeStructure;
  institution: Institution;
  levels: string;
  canManage?: boolean;
}>();

const emit = defineEmits<{
  issue: [];
  edit: [];
  copy: [];
  remove: [];
}>();

const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const money = useMoney(() => structure.currency || institution.currency);

const subtitle = computed<string>(() =>
  [structure.period_name ?? t("fees.structures.wholeYear"), levels].filter(Boolean).join(" · "));

const totals = computed<{ key: string; label: string; amount: number }[]>(() => {
  const sum = (audiences: FeeAudience[]) =>
    structure.lines
      .filter(line => audiences.includes(line.audience))
      .reduce((total, line) => total + line.amount_minor, 0);

  if (structure.lines.some(line => line.audience !== "all")) {
    return [
      {
        key: "day",
        label: t("fees.audiences.day"),
        amount: sum(["all", "day"]),
      },
      {
        key: "boarding",
        label: t("fees.audiences.boarding"),
        amount: sum(["all", "boarding"]),
      },
    ];
  }

  return [
    {
      key: "all",
      label: t("fees.total"),
      amount: sum(["all", "day", "boarding"]),
    },
  ];
});

/** Close the slideover before opening another modal or confirmation dialog. */
function leave(action: "issue" | "edit" | "copy" | "remove") {
  open.value = false;
  if (action === "issue") emit("issue");
  else if (action === "edit") emit("edit");
  else if (action === "copy") emit("copy");
  else emit("remove");
}
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="structure.name"
    :description="subtitle"
    :ui="{ content: 'sm:max-w-xl' }"
  >
    <template #body>
      <div class="space-y-6">
        <!-- Totals summary -->
        <dl
          class="grid gap-4"
          :class="totals.length > 1 ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <div
            v-for="item in totals"
            :key="item.key"
            class="space-y-1"
          >
            <dt class="text-xs font-medium text-muted sm:text-sm">
              {{ item.label }}
            </dt>

            <dd class="text-xl font-semibold tracking-tight tabular-nums text-highlighted sm:text-2xl">
              {{ money(item.amount) }}
            </dd>
          </div>
        </dl>

        <!-- Key metadata -->
        <dl class="divide-y divide-default border-y border-default text-sm">
          <div class="flex items-center justify-between gap-4 py-2.5">
            <dt class="flex items-center gap-2 text-muted">
              <UIcon
                name="i-lucide-calendar"
                class="size-4 shrink-0 text-dimmed"
              />
              {{ t("fees.structures.period") }}
            </dt>

            <dd class="text-end font-medium text-highlighted">
              {{ structure.period_name ?? t("fees.structures.wholeYear") }}
            </dd>
          </div>

          <div class="flex items-center justify-between gap-4 py-2.5">
            <dt class="flex items-center gap-2 text-muted">
              <UIcon
                name="i-lucide-layers"
                class="size-4 shrink-0 text-dimmed"
              />
              {{ t("fees.structures.levels") }}
            </dt>

            <dd class="text-end text-highlighted">
              {{ levels }}
            </dd>
          </div>

          <div class="flex items-center justify-between gap-4 py-2.5">
            <dt class="flex items-center gap-2 text-muted">
              <UIcon
                name="i-lucide-calendar-clock"
                class="size-4 shrink-0 text-dimmed"
              />
              {{ t("fees.due") }}
            </dt>

            <dd class="text-end tabular-nums text-highlighted">
              {{ formatDay(structure.due_on, locale) }}
            </dd>
          </div>

          <div class="flex items-center justify-between gap-4 py-2.5">
            <dt class="flex items-center gap-2 text-muted">
              <UIcon
                name="i-lucide-file-text"
                class="size-4 shrink-0 text-dimmed"
              />
              {{ t("fees.tabs.invoices") }}
            </dt>

            <dd class="text-end text-highlighted">
              <UBadge
                :label="t('fees.structures.issued', { count: structure.invoice_count })"
                :color="structure.invoice_count > 0 ? 'primary' : 'neutral'"
                variant="subtle"
                size="sm"
              />
            </dd>
          </div>
        </dl>

        <!-- Full itemized charges -->
        <section class="space-y-2.5">
          <h3 class="text-sm font-semibold text-highlighted">
            {{ t("fees.lines.title") }}
          </h3>

          <dl class="surface divide-y divide-default overflow-hidden text-sm">
            <div
              v-for="(line, index) in structure.lines"
              :key="index"
              class="flex items-start justify-between gap-4 px-4 py-3"
            >
              <dt class="min-w-0 space-y-0.5">
                <span class="block font-medium text-highlighted">{{ line.description }}</span>

                <span class="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  <span>{{ t(`fees.categories.${line.category}`) }}</span>

                  <template v-if="line.audience !== 'all'">
                    <span aria-hidden="true">·</span>

                    <span>{{ t(`fees.audiences.${line.audience}`) }}</span>
                  </template>
                </span>
              </dt>

              <dd class="shrink-0 font-medium tabular-nums text-highlighted">
                {{ money(line.amount_minor) }}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </template>

    <template
      v-if="canManage"
      #footer
    >
      <div class="flex w-full flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1">
          <UButton
            :label="t('common.delete')"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="sm"
            :disabled="structure.invoice_count > 0"
            @click="leave('remove')"
          />

          <UButton
            :label="t('fees.structures.copy')"
            icon="i-lucide-copy"
            color="neutral"
            variant="ghost"
            size="sm"
            @click="leave('copy')"
          />
        </div>

        <div class="flex items-center gap-2">
          <UButton
            :label="t('common.edit')"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
            size="sm"
            :disabled="structure.invoice_count > 0"
            @click="leave('edit')"
          />

          <UButton
            :label="t('fees.issue.action')"
            icon="i-lucide-send"
            size="sm"
            @click="leave('issue')"
          />
        </div>
      </div>
    </template>
  </USlideover>
</template>
