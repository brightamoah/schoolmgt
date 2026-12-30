<script lang="ts" setup>
import type { Activity } from "@athena/contracts";

const { activity, canManage = false } = defineProps<{
  activity: Activity;
  canManage?: boolean;
}>();

const emit = defineEmits<{ edit: []; deleted: [] }>();
const open = defineModel<boolean>("open", { default: false });

const { t, locale } = useI18n();
const confirm = useConfirm();
const { run, pending } = useApiAction();
const { online } = useOffline();

const facts = computed(() => {
  const { starts_on: from, ends_on: to, starts_at: start, ends_at: end } = activity;
  const dates = from === to
    ? formatDay(from, locale.value)
    : `${formatDay(from, locale.value)} – ${formatDay(to, locale.value)}`;
  return [
    { icon: "i-lucide-calendar", text: dates },
    {
      icon: "i-lucide-clock",
      text: start && end
        ? formatClockRange(start, end, locale.value)
        : t("schedule.activity.allDay"),
    },
    {
      icon: "i-lucide-repeat",
      text: activity.repeat_until && t("schedule.activity.weeklyUntil", {
        date: formatDay(activity.repeat_until, locale.value),
      }),
    },
    { icon: "i-lucide-map-pin", text: activity.location },
    { icon: "i-lucide-users-round", text: activity.class_name ?? t("schedule.activity.wholeSchool") },
    {
      icon: "i-lucide-eye-off",
      text: activity.audience === "staff" && t("schedule.activity.staffOnly"),
    },
  ].filter(fact => fact.text);
});

function edit() {
  open.value = false;
  emit("edit");
}

async function remove() {
  const confirmed = await confirm({
    type: "delete",
    title: t("schedule.activity.deleteConfirm.title", { name: activity.title }),
    description: activity.repeat_until
      ? t("schedule.activity.deleteConfirm.repeating")
      : t("schedule.activity.deleteConfirm.description"),
    confirmLabel: t("common.delete"),
  });
  if (!confirmed) return;
  const result = await run(() => $fetch(`/api/schedule/activities/${activity.id}`, { method: "DELETE" }));
  if (result) {
    open.value = false;
    emit("deleted");
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="activity.title"
  >
    <template #description>
      <span
        class="inline-flex items-center gap-1.5 font-medium text-tone-strong"
        :style="activityCategoryUi[activity.category].style"
      >
        <UIcon
          :name="activityCategoryUi[activity.category].icon"
          class="size-4 text-tone"
        />
        {{ t(`schedule.categories.${activity.category}`) }}
      </span>
    </template>

    <template #body>
      <div
        class="space-y-4"
        :style="activityCategoryUi[activity.category].style"
      >
        <ul class="space-y-2 text-sm">
          <li
            v-for="fact in facts"
            :key="fact.icon"
            class="flex items-center gap-3"
          >
            <UIcon
              :name="fact.icon"
              class="size-4 shrink-0 text-tone"
            />
            {{ fact.text }}
          </li>
        </ul>

        <p
          v-if="activity.description"
          class="text-sm whitespace-pre-line text-muted"
        >
          {{ activity.description }}
        </p>

        <div
          v-if="canManage"
          class="flex justify-end gap-2 pt-2"
        >
          <UButton
            :label="t('common.delete')"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            :loading="pending"
            :disabled="!online"
            @click="remove"
          />

          <UButton
            :label="t('common.edit')"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
            :disabled="!online"
            @click="edit"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
