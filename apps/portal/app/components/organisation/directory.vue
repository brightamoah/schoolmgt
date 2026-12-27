<script lang="ts" setup>
import type { Position } from "@athena/contracts";
import type { TreeItem } from "@nuxt/ui";
import type { PositionNode } from "~/utils/positionTree";

/** The organogram as folders: a position opens to show who reports to it. */
const { positions, searching = false } = defineProps<{
  positions: Position[];
  /** Opens every folder, so no match stays hidden. */
  searching?: boolean;
}>();

const emit = defineEmits<{ pick: [id: string] }>();

const { t } = useI18n();

function toItem(node: PositionNode): TreeItem {
  return {
    id: node.position.id,
    label: node.position.title,
    position: node.position,
    children: node.children.length > 0
      ? node.children.map(toItem)
      : undefined,
  };
}
const items = computed<TreeItem[]>(() => positionTree(positions).map(toItem));

const parents = computed<string[]>(() => [
  ...new Set(positions.flatMap(item => item.parent_id ?? [])),
]);
const chosen = ref<string[] | null>(null);
/** Two levels are open at first; a search opens all. */
const expanded = computed<string[]>({
  get: () => {
    if (searching) return parents.value;
    if (chosen.value) return chosen.value;
    const top = new Set(positions.filter(item => !item.parent_id).map(item => item.id));
    return parents.value.filter(id => top.has(id) || top.has(positions.find(item => item.id === id)?.parent_id ?? ""));
  },
  set: (value) => {
    chosen.value = value;
  },
});

function names(position: Position): string {
  return position.holders.map(holder => holder.name).join(", ");
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex justify-end gap-1">
      <UButton
        :label="t('organisation.expandAll')"
        icon="i-lucide-chevrons-up-down"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="chosen = parents"
      />

      <UButton
        :label="t('organisation.collapseAll')"
        icon="i-lucide-chevrons-down-up"
        color="neutral"
        variant="ghost"
        size="sm"
        @click="chosen = []"
      />
    </div>

    <div class="surface overflow-x-auto p-3">
      <!-- UTree leaves open folders out of the server render, so it is drawn in the browser. -->
      <ClientOnly>
        <UTree
          v-model:expanded="expanded"
          :items="items"
          :get-key="item => String(item.id)"
          size="lg"
        >
          <template #item-leading="{ item, expanded: isOpen }">
            <UIcon
              :name="item.children?.length ? (isOpen ? 'i-lucide-folder-open' : 'i-lucide-folder') : 'i-lucide-user-round'"
              class="size-5 shrink-0 text-primary"
            />
          </template>

          <template #item-label="{ item }">
            <span class="flex min-w-0 flex-wrap items-baseline gap-x-3">
              <span class="font-medium text-highlighted">{{ item.position.title }}</span>

              <span
                class="text-sm"
                :class="names(item.position) ? 'text-muted' : 'text-warning'"
              >{{ names(item.position) || t("organisation.vacant") }}</span>

              <span
                v-if="item.position.department"
                class="text-xs text-dimmed"
              >{{ item.position.department }}</span>
            </span>
          </template>

          <template #item-trailing="{ item, expanded: isOpen }">
            <span class="ms-auto flex items-center gap-1">
              <UButton
                icon="i-lucide-panel-right-open"
                color="neutral"
                variant="ghost"
                size="xs"
                :aria-label="t('organisation.open', { title: item.position.title })"
                @click.stop="emit('pick', item.position.id)"
                @keydown.enter.stop
                @keydown.space.stop
              />

              <UIcon
                v-if="item.children?.length"
                name="i-lucide-chevron-down"
                class="size-4 text-dimmed transition-transform"
                :class="isOpen ? 'rotate-180' : ''"
              />

              <span
                v-else
                class="size-4"
              />
            </span>
          </template>
        </UTree>

        <template #fallback>
          <div class="space-y-2">
            <USkeleton
              v-for="row in Math.min(positions.length, 6)"
              :key="row"
              class="h-9 w-full"
            />
          </div>
        </template>
      </ClientOnly>
    </div>
  </div>
</template>
