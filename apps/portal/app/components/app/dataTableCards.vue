<script lang="ts" setup generic="T extends object">
// Mobile card layout for AppDataTable: Nuxt UI's UTable renders a wide HTML table; on phones this
// presents each row as a touch-friendly card showing only the primary title, key fields and actions.
import type { TableColumn, TableRow } from "@nuxt/ui";
import type { Cell, RowSelectionState, Updater } from "@tanstack/vue-table";
import { FlexRender, getCoreRowModel, getPaginationRowModel, useVueTable } from "@tanstack/vue-table";

const {
  data,
  columns,
  loading = false,
  pageIndex = 0,
  pageSize = 10,
  fromServer = false,
  maxFields = 4,
  getRowId,
  onSelect,
} = defineProps<{
  data: T[];
  columns: TableColumn<T>[];
  loading?: boolean;
  pageIndex?: number;
  pageSize?: number;
  fromServer?: boolean;
  /** Maximum number of secondary fields shown on each mobile card. */
  maxFields?: number;
  getRowId?: (row: T) => string;
  onSelect?: (event: Event, row: TableRow<T>) => void;
}>();

const rowSelection = defineModel<RowSelectionState>("rowSelection");

const slots = useSlots();

interface MobileColumnMeta {
  mobile?: "title" | "hidden";
}

function columnPriority(column: TableColumn<T>): MobileColumnMeta["mobile"] {
  return (column.meta as MobileColumnMeta | undefined)?.mobile;
}

const table = useVueTable<T>({
  get data() {
    return data;
  },
  get columns() {
    return columns;
  },
  getRowId: (row, index) => (getRowId
    ? getRowId(row)
    : String(index)),
  getCoreRowModel: getCoreRowModel(),
  getPaginationRowModel: getPaginationRowModel(),
  manualPagination: fromServer,
  autoResetPageIndex: false,
  state: {
    get pagination() {
      return {
        pageIndex: fromServer ? 0 : pageIndex,
        pageSize,
      };
    },
    get rowSelection() {
      return rowSelection.value ?? {};
    },
  },
  onRowSelectionChange: (updater: Updater<RowSelectionState>) => {
    const current = rowSelection.value ?? {};
    rowSelection.value = typeof updater === "function"
      ? updater(current)
      : updater;
  },
});

const rows = computed<TableRow<T>[]>(() => table.getRowModel().rows);

const selectColumn = computed(() =>
  table.getAllLeafColumns().find(column => column.id === "select") ?? null);

const selectHeaderCell = computed(() => {
  if (!selectColumn.value) return null;
  const headerGroup = table.getHeaderGroups()[0];
  return headerGroup?.headers.find(header => header.column.id === "select") ?? null;
});

function partitionCells(row: TableRow<T>) {
  const visible = row.getVisibleCells();
  const select = visible.find(cell => cell.column.id === "select") ?? null;
  const actions = visible.find(cell => cell.column.id === "actions") ?? null;
  const content = visible.filter(cell =>
    cell.column.id !== "select"
    && cell.column.id !== "actions"
    && columnPriority(cell.column.columnDef) !== "hidden");

  const title = content.find(cell => columnPriority(cell.column.columnDef) === "title")
    ?? content[0]
    ?? null;
  const details = content
    .filter(cell => cell !== title)
    .slice(0, maxFields);

  return { select, actions, title, details };
}

const cards = computed(() =>
  rows.value.map(row => ({
    row,
    ...partitionCells(row),
  })));

// Stable functional component so cell children (dropdowns, checkboxes) keep state across re-renders.
function CellContent(props: { cell: Cell<T, unknown> }) {
  const slot = slots[`${props.cell.column.id}-cell`];
  if (slot) return slot(props.cell.getContext());
  return h(FlexRender, {
    render: props.cell.column.columnDef.cell,
    props: props.cell.getContext(),
  });
}

function handleCardClick(event: Event, row: TableRow<T>) {
  if (!onSelect) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("a, button, input, select, textarea, [role='checkbox'], [role='menuitem'], [role='button']")) {
    return;
  }
  onSelect(event, row);
}
</script>

<template>
  <div>
    <!-- Select-all bar when table supports row selection -->
    <div
      v-if="selectHeaderCell && rows.length > 0"
      class="flex items-center gap-2.5 border-b border-muted bg-elevated/50 px-4 py-2.5"
    >
      <FlexRender
        :render="selectHeaderCell.column.columnDef.header"
        :props="selectHeaderCell.getContext()"
      />

      <span class="text-xs font-medium text-muted">
        {{ table.getSelectedRowModel().rows.length }} / {{ rows.length }}
      </span>
    </div>

    <!-- Loading state -->
    <div
      v-if="loading && rows.length === 0"
      class="divide-y divide-default"
    >
      <slot name="loading">
        <div
          v-for="item in 3"
          :key="item"
          class="space-y-2.5 p-4"
        >
          <USkeleton class="h-4 w-44 max-w-full" />

          <div class="grid grid-cols-2 gap-3">
            <USkeleton class="h-3.5 w-24" />

            <USkeleton class="h-3.5 w-20" />
          </div>
        </div>
      </slot>
    </div>

    <!-- Empty state -->
    <div
      v-else-if="rows.length === 0"
      class="px-4 py-6"
    >
      <slot name="empty" />
    </div>

    <!-- Mobile card list -->
    <ul
      v-else
      class="divide-y divide-default"
    >
      <li
        v-for="card in cards"
        :key="card.row.id"
        class="px-4 py-3.5 transition-colors"
        :class="[
          onSelect ? 'cursor-pointer hover:bg-muted/35 active:bg-muted/50' : '',
          card.row.getIsSelected() ? 'bg-primary/5' : '',
        ]"
        @click="handleCardClick($event, card.row)"
      >
        <slot
          v-if="$slots['mobile-card']"
          name="mobile-card"
          :row="card.row"
        />

        <div
          v-else
          class="space-y-2.5"
        >
          <div class="flex items-start gap-2.5">
            <div
              v-if="card.select"
              class="shrink-0 pt-0.5"
              @click.stop
            >
              <CellContent :cell="card.select" />
            </div>

            <div
              v-if="card.title"
              class="min-w-0 flex-1 text-sm"
            >
              <CellContent :cell="card.title" />
            </div>

            <div
              v-if="card.actions"
              class="-me-1.5 -mt-1 shrink-0"
              @click.stop
            >
              <CellContent :cell="card.actions" />
            </div>
          </div>

          <dl
            v-if="card.details.length > 0"
            class="grid grid-cols-2 gap-x-4 gap-y-2"
            :class="card.select ? 'ps-7' : ''"
          >
            <div
              v-for="cell in card.details"
              :key="cell.id"
              class="min-w-0 space-y-0.5"
            >
              <dt
                v-if="getTableColumnLabel(cell.column.columnDef)"
                class="truncate text-[11px] font-medium text-muted"
              >
                {{ getTableColumnLabel(cell.column.columnDef) }}
              </dt>

              <dd class="min-w-0 break-words text-sm text-default">
                <CellContent :cell="cell" />
              </dd>
            </div>
          </dl>
        </div>
      </li>
    </ul>
  </div>
</template>
