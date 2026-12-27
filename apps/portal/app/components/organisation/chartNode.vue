<script lang="ts" setup>
// Nuxt UI has no organisation chart; one branch draws itself and its children, joined by lines.
import type { PositionNode } from "~/utils/positionTree";

const { node, editable = false, dragging = null, blocked, highlighted } = defineProps<{
  node: PositionNode;
  editable?: boolean;
  /** The position being dragged. */
  dragging?: string | null;
  /** Where it cannot go: itself and everything below it. */
  blocked: Set<string>;
  /** Search matches; null when nobody is searching. */
  highlighted: Set<string> | null;
}>();

const emit = defineEmits<{
  pick: [id: string];
  drag: [id: string | null];
  drop: [parentId: string];
}>();

const { t } = useI18n();

const open = ref<boolean>(true);
const over = ref<boolean>(false);

const canDrop = computed<boolean>(() => dragging !== null && !blocked.has(node.position.id));
const people = computed<string>(() => node.position.holders.map(holder => holder.name).join(", "));

function onDragStart(event: DragEvent) {
  event.dataTransfer?.setData("text/plain", node.position.title);
  emit("drag", node.position.id);
}
function onDragOver(event: DragEvent) {
  if (!canDrop.value) return;
  event.preventDefault();
  over.value = true;
}
function onDrop() {
  over.value = false;
  if (canDrop.value) emit("drop", node.position.id);
}
</script>

<template>
  <li class="org-branch">
    <div
      class="w-52 surface transition-[border-color,opacity]"
      :class="[
        over ? 'border-primary' : '',
        dragging === node.position.id || (highlighted && !highlighted.has(node.position.id)) ? 'opacity-50' : '',
      ]"
      :draggable="editable"
      @dragstart.stop="onDragStart"
      @dragend="emit('drag', null)"
      @dragover="onDragOver"
      @dragleave="over = false"
      @drop.prevent.stop="onDrop"
    >
      <UButton
        color="neutral"
        variant="ghost"
        block
        class="flex-col gap-1.5 px-3 py-3 text-center"
        :class="editable ? 'cursor-grab active:cursor-grabbing' : ''"
        @click="emit('pick', node.position.id)"
      >
        <UAvatarGroup
          v-if="node.position.holders.length > 0"
          :max="3"
          size="sm"
        >
          <UAvatar
            v-for="holder in node.position.holders"
            :key="holder.user_id"
            :text="generateInitials(holder.name)"
            :alt="holder.name"
            :style="{ backgroundColor: generateColor(holder.user_id) }"
            :ui="{
              fallback: 'text-ink-highlighted',
            }"
          />
        </UAvatarGroup>

        <span class="w-full text-sm font-medium text-balance text-highlighted">{{ node.position.title }}</span>

        <span
          class="w-full truncate text-xs font-normal"
          :class="people ? 'text-muted' : 'text-warning'"
        >{{ people || t("organisation.vacant") }}</span>

        <span
          v-if="node.position.department"
          class="w-full truncate text-xs font-normal text-dimmed"
        >{{ node.position.department }}</span>
      </UButton>
    </div>

    <UButton
      v-if="node.children.length > 0"
      :label="String(node.children.length)"
      :icon="open ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      color="neutral"
      variant="link"
      size="xs"
      :aria-expanded="open"
      :aria-label="open
        ? t('organisation.collapse', { title: node.position.title })
        : t('organisation.expand', { title: node.position.title })"
      @click="open = !open"
    />

    <ul
      v-if="open && node.children.length > 0"
      class="org-children"
    >
      <OrganisationChartNode
        v-for="child in node.children"
        :key="child.position.id"
        :node="child"
        :editable="editable"
        :dragging="dragging"
        :blocked="blocked"
        :highlighted="highlighted"
        @pick="emit('pick', $event)"
        @drag="emit('drag', $event)"
        @drop="emit('drop', $event)"
      />
    </ul>
  </li>
</template>

<style scoped>
.org-branch {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-inline: 0.5rem;
}

.org-children {
  position: relative;
  display: flex;
  justify-content: center;
  padding-top: 1.25rem;
}

/* The line down from the parent. */
.org-children::before {
  position: absolute;
  top: 0;
  inset-inline-start: 50%;
  height: 0.625rem;
  border-inline-start: 1px solid var(--ui-border-accented);
  content: "";
}

/* The line down to each child. */
.org-children > .org-branch::before {
  position: absolute;
  top: -0.625rem;
  inset-inline-start: 50%;
  height: 0.625rem;
  border-inline-start: 1px solid var(--ui-border-accented);
  content: "";
}

/* The line across the children, from the middle of the first to the middle of the last. */
.org-children > .org-branch::after {
  position: absolute;
  top: -0.625rem;
  inset-inline: 0;
  border-top: 1px solid var(--ui-border-accented);
  content: "";
}

.org-children > .org-branch:first-child::after {
  inset-inline-start: 50%;
}

.org-children > .org-branch:last-child::after {
  inset-inline-end: 50%;
}
</style>
