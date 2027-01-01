<script lang="ts" setup>
import type { DashboardCard, DashboardCardWidth, DashboardLayout } from "@athena/contracts";
import {
  allowedCardWidths,
  cardWidth,
  completeDashboardLayout,
  hideDashboardCard,
  moveDashboardCard,
  nextCardWidth,
  resizeDashboardCard,
  showDashboardCard,
} from "@athena/contracts";

/**
 * Single unified 12-column dashboard board where every individual card can be dragged anywhere
 * (including placing compact cards like birthdays right beside any chart), resized, or hidden.
 */
const { available, saved = null } = defineProps<{
  /** The cards this person has in this school. */
  available: readonly DashboardCard[];
  saved?: DashboardLayout | null;
}>();
const arranging = defineModel<boolean>("arranging", { default: false });
defineSlots<Partial<Record<DashboardCard, () => unknown>>>();

const MAX_HISTORY = 50;

const { t } = useI18n();
const { run } = useApiAction();
const confirm = useConfirm();

/** What is saved, or about to be; null for the normal order. */
const stored = shallowRef<DashboardLayout | null>(saved);
const layout = computed<DashboardLayout>(() => completeDashboardLayout(stored.value));
const past = shallowRef<(DashboardLayout | null)[]>([]);
const future = shallowRef<(DashboardLayout | null)[]>([]);

let saving = false;
/** The last order the server accepted. */
let accepted: DashboardLayout | null = saved;

const canUndo = computed<boolean>(() => past.value.length > 0);
const canRedo = computed<boolean>(() => future.value.length > 0);

watch(() => saved, (value) => {
  if (arranging.value || saving) return;
  accepted = value;
  stored.value = value;
});

function forgetSteps() {
  past.value = [];
  future.value = [];
}

watch(arranging, (active) => {
  if (!active) forgetSteps();
});

const isShown = (card: DashboardCard) => available.includes(card);
const visibleCards = computed<DashboardCard[]>(() => layout.value.cards.filter(isShown));
const hidden = computed<DashboardCard[]>(() => layout.value.hidden.filter(isShown));

const SPAN_CLASS: Record<DashboardCardWidth, string> = {
  4: "lg:col-span-4",
  6: "lg:col-span-6",
  8: "lg:col-span-8",
  12: "lg:col-span-12",
};

const WIDTH_BADGE: Record<DashboardCardWidth, string> = {
  4: "1/3",
  6: "1/2",
  8: "2/3",
  12: "100%",
};

/** Saves one change at a time. Changes made meanwhile go together in the next request, so the last one always wins. */
async function save() {
  if (saving) return;
  saving = true;
  try {
    while (stored.value !== accepted) {
      const sent = stored.value;
      const done = await run(() => $fetch("/api/account/dashboard", {
        method: "PUT",
        body: { layout: sent },
      }));
      if (!done) {
        stored.value = accepted;
        forgetSteps();
        return;
      }
      accepted = sent;
    }
  }
  finally {
    saving = false;
  }
}

function keep(next: DashboardLayout | null) {
  past.value = [
    ...past.value.slice(-(MAX_HISTORY - 1)),
    stored.value,
  ];
  future.value = [];
  stored.value = next;
  void save();
}

function undo() {
  if (!canUndo.value) return;
  future.value = [stored.value, ...future.value];
  stored.value = past.value.at(-1) ?? null;
  past.value = past.value.slice(0, -1);
  void save();
}

function redo() {
  if (!canRedo.value) return;
  past.value = [...past.value, stored.value];
  stored.value = future.value[0] ?? null;
  future.value = future.value.slice(1);
  void save();
}

function move(card: DashboardCard | undefined, toIndex: number) {
  if (card) keep(moveDashboardCard(layout.value, card, toIndex, isShown));
}

function cycleWidth(card: DashboardCard) {
  const next = nextCardWidth(layout.value, card);
  keep(resizeDashboardCard(layout.value, card, next));
}

function hide(card: DashboardCard) {
  keep(hideDashboardCard(layout.value, card));
}

function show(card: DashboardCard) {
  keep(showDashboardCard(layout.value, card));
}

async function reset() {
  const confirmed = await confirm({
    type: "confirm",
    title: t("dashboardLayout.reset.title"),
    description: t("dashboardLayout.reset.description"),
    confirmLabel: t("dashboardLayout.reset.action"),
  });
  if (confirmed) keep(null);
}

function onKeydown(event: KeyboardEvent) {
  if (!arranging.value || !(event.ctrlKey || event.metaKey) || event.altKey) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) {
    event.preventDefault();
    undo();
  }
  else if (key === "y" || (key === "z" && event.shiftKey)) {
    event.preventDefault();
    redo();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div
    class="space-y-6"
    :class="arranging ? 'pb-20' : ''"
  >
    <div
      v-if="arranging"
      class="flex flex-wrap items-center justify-between gap-3 p-4 surface"
    >
      <p class="text-sm text-muted">
        {{ t("dashboardLayout.help") }}
      </p>

      <UButton
        :label="t('dashboardLayout.reset.action')"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="reset"
      />
    </div>

    <FormSortableList
      as="ul"
      :disabled="!arranging"
      whole-item
      class="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12"
      :class="arranging ? 'rounded-xl p-2 outline-1 outline-dashed outline-default' : ''"
      @move="(from, to) => move(visibleCards[from], to)"
    >
      <li
        v-for="(card, index) in visibleCards"
        :key="card"
        data-sortable
        class="flex min-w-0 list-none flex-col"
        :class="[
          SPAN_CLASS[cardWidth(layout, card)],
          arranging ? 'cursor-grab select-none rounded-xl p-1.5 outline-1 outline-dashed outline-accented/70 active:cursor-grabbing' : 'has-[>div:empty]:hidden',
        ]"
      >
        <div
          v-if="arranging"
          class="mb-2 flex items-center gap-1"
        >
          <FormDragHandle
            :index="index"
            :count="visibleCards.length"
            axis="both"
            @move="(_from, to) => move(card, to)"
          />

          <span class="min-w-0 flex-1 truncate text-xs font-medium text-highlighted">
            {{ t(`dashboardLayout.cards.${card}`) }}
          </span>

          <UButton
            v-if="allowedCardWidths(card).length > 1"
            data-drag-ignore
            :label="WIDTH_BADGE[cardWidth(layout, card)]"
            icon="i-lucide-columns-3"
            color="neutral"
            variant="ghost"
            size="xs"
            class="hidden lg:inline-flex"
            :aria-label="t('dashboardLayout.resize', { card: t(`dashboardLayout.cards.${card}`) })"
            :title="t('dashboardLayout.resize', { card: t(`dashboardLayout.cards.${card}`) })"
            @click="cycleWidth(card)"
          />

          <UButton
            data-drag-ignore
            icon="i-lucide-eye-off"
            color="neutral"
            variant="ghost"
            size="xs"
            :aria-label="t('dashboardLayout.hide', { card: t(`dashboardLayout.cards.${card}`) })"
            :title="t('dashboardLayout.hide', { card: t(`dashboardLayout.cards.${card}`) })"
            @click="hide(card)"
          />
        </div>

        <div
          v-if="arranging"
          inert
          class="flex flex-1 flex-col [&>*]:flex-1"
        >
          <slot :name="card" />
        </div>

        <div
          v-else
          class="flex flex-1 flex-col [&>*]:flex-1"
        >
          <slot :name="card" />
        </div>
      </li>
    </FormSortableList>

    <section
      v-if="arranging && hidden.length > 0"
      class="space-y-3"
    >
      <h3 class="text-base font-semibold text-highlighted">
        {{ t("dashboardLayout.hidden") }}
      </h3>

      <div class="flex flex-wrap gap-2">
        <UButton
          v-for="card in hidden"
          :key="card"
          :label="t(`dashboardLayout.cards.${card}`)"
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          size="sm"
          @click="show(card)"
        />
      </div>
    </section>

    <Teleport to="body">
      <Transition
        enter-active-class="transition-[opacity,transform] duration-200 ease-[var(--ease-out-expo)]"
        leave-active-class="transition-[opacity,transform] duration-150 ease-in"
        enter-from-class="translate-y-2 opacity-0"
        leave-to-class="translate-y-2 opacity-0"
      >
        <div
          v-if="arranging"
          role="toolbar"
          :aria-label="t('dashboardLayout.arrange')"
          class="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-default bg-default/95 px-2 py-1.5 shadow-raised backdrop-blur-md sm:bottom-8"
        >
          <UButton
            icon="i-lucide-undo-2"
            :label="t('dashboardLayout.undo')"
            :aria-label="t('dashboardLayout.undo')"
            :title="`${t('dashboardLayout.undo')} (Ctrl+Z)`"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="!canUndo"
            :ui="{ label: 'hidden sm:inline' }"
            @click="undo"
          />

          <UButton
            icon="i-lucide-redo-2"
            :label="t('dashboardLayout.redo')"
            :aria-label="t('dashboardLayout.redo')"
            :title="`${t('dashboardLayout.redo')} (Ctrl+Y)`"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="!canRedo"
            :ui="{ label: 'hidden sm:inline' }"
            @click="redo"
          />

          <USeparator
            orientation="vertical"
            class="mx-0.5 h-5"
          />

          <UButton
            :label="t('dashboardLayout.done')"
            icon="i-lucide-check"
            size="sm"
            @click="arranging = false"
          />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
