<script lang="ts" setup>
import type { DashboardCard, DashboardLayout, DashboardZone } from "@athena/contracts";
import { completeDashboardLayout, DASHBOARD_CARDS, moveDashboardCard, zoneWidth } from "@athena/contracts";

/** The dashboard's cards in the order somebody chose. Each card is a slot with its own name. */
const { available, saved = null, sideTitle } = defineProps<{
  /** The cards this person has here. */
  available: readonly DashboardCard[];
  saved?: DashboardLayout | null;
  sideTitle: string;
}>();
const arranging = defineModel<boolean>("arranging", { default: false });
defineSlots<Partial<Record<DashboardCard, () => unknown>>>();

const { t } = useI18n();
const { run } = useApiAction();
const confirm = useConfirm();

/** What was just saved, until the page has loaded it again. */
const layout = ref<DashboardLayout>(completeDashboardLayout(saved));
watch(() => saved, (value) => {
  if (!arranging.value) layout.value = completeDashboardLayout(value);
});

const isShown = (card: DashboardCard) => available.includes(card);
const cardsIn = (zone: DashboardZone) => layout.value[zone].filter(isShown);
const hidden = computed<DashboardCard[]>(() => layout.value.hidden.filter(isShown));

async function keep(next: DashboardLayout | null) {
  const before = layout.value;
  layout.value = completeDashboardLayout(next);
  const done = await run(() => $fetch("/api/account/dashboard", {
    method: "PUT",
    body: { layout: next },
  }));
  if (!done) layout.value = before;
}

function move(card: DashboardCard | undefined, zone: DashboardZone, index: number) {
  if (card) void keep(moveDashboardCard(layout.value, card, { zone, index }, isShown));
}
const OTHER: Record<DashboardZone, DashboardZone> = {
  top: "bottom",
  bottom: "top",
  main: "side",
  side: "main",
};
function hide(card: DashboardCard) {
  const next = Object.fromEntries(Object.entries(layout.value)
    .map(([zone, cards]) => [
      zone,
      cards.filter(item => item !== card),
    ])) as DashboardLayout;
  void keep({
    ...next,
    hidden: [...next.hidden, card],
  });
}
function show(card: DashboardCard) {
  const zone = DASHBOARD_CARDS[card];
  move(card, zone, cardsIn(zone).length);
}
async function reset() {
  const confirmed = await confirm({
    type: "confirm",
    title: t("dashboardLayout.reset.title"),
    description: t("dashboardLayout.reset.description"),
    confirmLabel: t("dashboardLayout.reset.action"),
  });
  if (confirmed) await keep(null);
}

const columns = [
  { zone: "main", class: "xl:col-span-7" },
  { zone: "side", class: "xl:col-span-5" },
] as const;
const rows = [
  ["top"],
  ["main", "side"],
  ["bottom"],
] as const;
</script>

<template>
  <div class="space-y-8">
    <div
      v-if="arranging"
      class="flex flex-wrap items-center justify-between gap-3 p-4 surface"
    >
      <p class="text-sm text-muted">
        {{ t("dashboardLayout.help") }}
      </p>

      <div class="flex gap-2">
        <UButton
          :label="t('dashboardLayout.reset.action')"
          color="neutral"
          variant="ghost"
          size="sm"
          @click="reset"
        />

        <UButton
          :label="t('dashboardLayout.done')"
          icon="i-lucide-check"
          size="sm"
          @click="arranging = false"
        />
      </div>
    </div>

    <template
      v-for="row in rows"
      :key="row[0]"
    >
      <h3
        v-if="row.length > 1"
        class="!mb-4 text-highlighted type-card-title"
      >
        {{ sideTitle }}
      </h3>

      <div
        v-if="arranging || row.some(zone => cardsIn(zone).length > 0)"
        :class="row.length > 1 ? '!mt-4 grid grid-cols-1 items-start gap-6 xl:grid-cols-12' : ''"
      >
        <FormSortableList
          v-for="zone in row"
          :key="zone"
          :name="zone"
          :exchange="`dashboard-${zoneWidth(zone)}`"
          :disabled="!arranging"
          class="min-w-0"
          :class="[
            zoneWidth(zone) === 'full' ? 'space-y-8' : 'space-y-6',
            columns.find(item => item.zone === zone)?.class,
            arranging ? 'min-h-20 rounded-lg outline-1 outline-dashed outline-offset-8 outline-default' : '',
          ]"
          @move="(from, to) => move(cardsIn(zone)[from], zone, to)"
          @transfer="change => move(cardsIn(change.from as DashboardZone)[change.fromIndex], change.to as DashboardZone, change.toIndex)"
        >
          <li
            v-for="(card, index) in cardsIn(zone)"
            :key="card"
            data-sortable
            class="min-w-0 list-none empty:hidden"
          >
            <div
              v-if="arranging"
              class="mb-2 flex items-center gap-1"
            >
              <FormDragHandle
                :index="index"
                :count="Math.max(cardsIn(zone).length, 2)"
                @move="(from, to) => to < cardsIn(zone).length && move(card, zone, to)"
              />

              <span class="min-w-0 flex-1 truncate text-sm font-medium text-highlighted">{{ t(`dashboardLayout.cards.${card}`) }}</span>

              <UButton
                :icon="zoneWidth(zone) === 'full' ? 'i-lucide-arrow-down-up' : 'i-lucide-arrow-left-right'"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t(`dashboardLayout.moveTo.${OTHER[zone]}`, { card: t(`dashboardLayout.cards.${card}`) })"
                :title="t(`dashboardLayout.moveTo.${OTHER[zone]}`, { card: t(`dashboardLayout.cards.${card}`) })"
                @click="move(card, OTHER[zone], 0)"
              />

              <UButton
                icon="i-lucide-eye-off"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="t('dashboardLayout.hide', { card: t(`dashboardLayout.cards.${card}`) })"
                :title="t('dashboardLayout.hide', { card: t(`dashboardLayout.cards.${card}`) })"
                @click="hide(card)"
              />
            </div>

            <div
              v-if="arranging"
              inert
            >
              <slot :name="card" />
            </div>

            <slot
              v-else
              :name="card"
            />
          </li>
        </FormSortableList>
      </div>
    </template>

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
  </div>
</template>
