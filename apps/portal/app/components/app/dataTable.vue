<script lang="ts" setup generic="T extends object">
import type { TableColumn, TableRow, TableSlots } from "@nuxt/ui";
import type { RowSelectionState } from "@tanstack/vue-table";
import { getPaginationRowModel } from "@tanstack/vue-table";

// Every list of the portal: a UTable on wider screens and touch-friendly cards on mobile (< md).
// Lists from the server use `usePagedList()` and pass `loaded` and `total`: `data` holds the rows from the first
// one on, and the table pages, sorts and searches them itself. `total` alone means that `data` is one page from
// the server. Without either, `data` is everything.
const {
  data,
  columns,
  loading = false,
  total,
  loaded = false,
  pageSize = 10,
  wide = false,
  mobileCards = true,
  mobileMaxFields = 4,
  getRowId,
  onSelect,
} = defineProps<{
  data: T[];
  columns: TableColumn<T>[];
  loading?: boolean;
  total?: number;
  /** `data` starts at the first row, though more rows may still be on their way. */
  loaded?: boolean;
  pageSize?: number;
  /** For tables with a column per subject: columns take the room they need and the table scrolls. */
  wide?: boolean;
  /** Render touch-friendly cards instead of a horizontally scrolling table on mobile (< md). */
  mobileCards?: boolean;
  /** Maximum secondary fields displayed on each mobile card. */
  mobileMaxFields?: number;
  getRowId?: (row: T) => string;
  /** Opens the row's item: `@select`, or `:on-select` when only some people may. */
  onSelect?: (event: Event, row: TableRow<T>) => void;
}>();

defineOptions({ inheritAttrs: false });
defineSlots<TableSlots<T> & {
  "mobile-card"?: (props: { row: TableRow<T> }) => unknown;
}>();

const page = defineModel<number>("page", { default: 1 });
const rowSelection = defineModel<RowSelectionState>("rowSelection");

const attrs = useAttrs();
const { isMobile, mounted } = useScreen();

const fromServer = computed<boolean>(() => total !== undefined && !loaded);
const rowCount = computed<number>(() => total ?? data.length);
const showMobileCards = computed<boolean>(() => mobileCards && isMobile.value);

const pagination = computed({
  get: () => ({
    pageIndex: fromServer.value
      ? 0
      : page.value - 1,
    pageSize,
  }),
  set: (value) => {
    if (!fromServer.value) page.value = value.pageIndex + 1;
  },
});

// Filtering or deleting can leave the last page empty.
watch(rowCount, (count) => {
  const last = Math.max(1, Math.ceil(count / pageSize));
  if (page.value > last) page.value = last;
});
</script>

<template>
  <div class="overflow-hidden surface">
    <AppDataTableCards
      v-if="showMobileCards"
      v-model:row-selection="rowSelection"
      :data="data"
      :columns="columns"
      :loading="loading"
      :page-index="pagination.pageIndex"
      :page-size="pageSize"
      :from-server="fromServer"
      :max-fields="mobileMaxFields"
      :get-row-id="getRowId"
      :on-select="onSelect"
    >
      <template
        v-for="(_, name) in $slots"
        :key="name"
        #[name]="slotProps"
      >
        <slot
          :name="name"
          v-bind="slotProps ?? {}"
        />
      </template>
    </AppDataTableCards>

    <div
      v-else
      :class="mobileCards && !mounted ? 'hidden md:block' : ''"
    >
      <UTable
        v-bind="attrs"
        v-model:pagination="pagination"
        v-model:row-selection="rowSelection"
        :data="data"
        :columns="columns"
        :loading="loading"
        :get-row-id="getRowId"
        :on-select="onSelect"
        :pagination-options="{ getPaginationRowModel: getPaginationRowModel(), autoResetPageIndex: false }"
        :ui="{
          base: wide ? 'w-full border-collapse' : 'w-full min-w-2xl table-fixed border-collapse',
          thead: '[&>tr]:bg-elevated/50 [&>tr]:after:content-none',
          tbody: onSelect ? '[&>tr]:cursor-pointer [&>tr:hover]:bg-muted/40 [&>tr]:transition-colors' : '',
          th: 'border-b border-muted px-4 py-2.5 text-start text-xs font-semibold text-muted',
          td: 'border-b border-muted/60 px-4 py-3 text-sm whitespace-normal',
        }"
      >
        <template
          v-for="(_, name) in $slots"
          :key="name"
          #[name]="slotProps"
        >
          <slot
            :name="name"
            v-bind="slotProps ?? {}"
          />
        </template>
      </UTable>
    </div>

    <AppTablePagination
      v-if="rowCount > 0"
      v-model:page="page"
      :total="rowCount"
      :page-size="pageSize"
    />
  </div>
</template>
