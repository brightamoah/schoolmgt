<script lang="ts" setup generic="T extends object">
import type { TableColumn, TableRow, TableSlots } from "@nuxt/ui";
import { getPaginationRowModel } from "@tanstack/vue-table";

// Every list of the portal: a UTable with the same look, sorting and pages. Pass `total` when the
// server sends one page at a time (with `v-model:page`); otherwise the table pages `data` itself.
const { data, columns, loading = false, total, pageSize = 10, wide = false, onSelect } = defineProps<{
  data: T[];
  columns: TableColumn<T>[];
  loading?: boolean;
  total?: number;
  pageSize?: number;
  /** For tables with a column per subject: columns take the room they need and the table scrolls. */
  wide?: boolean;
  /** Opens the row's item: `@select`, or `:on-select` when only some people may. */
  onSelect?: (event: Event, row: TableRow<T>) => void;
}>();

defineOptions({ inheritAttrs: false });
defineSlots<TableSlots<T>>();
const page = defineModel<number>("page", { default: 1 });

const attrs = useAttrs();
const fromServer = computed<boolean>(() => total !== undefined);
const rowCount = computed<number>(() => total ?? data.length);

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
    <UTable
      v-bind="attrs"
      v-model:pagination="pagination"
      :data="data"
      :columns="columns"
      :loading="loading"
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

    <AppTablePagination
      v-if="rowCount > 0"
      v-model:page="page"
      :total="rowCount"
      :page-size="pageSize"
    />
  </div>
</template>
