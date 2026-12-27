import type { ButtonProps, DropdownMenuItem, TableColumn } from "@nuxt/ui";
import type { Column, HeaderContext } from "@tanstack/vue-table";
import type { Component } from "vue";
import { UButton, UCheckbox, UDropdownMenu } from "#components";

// Their full prop types include every route of the app, which is too much for `h()` to work out.
const Button = UButton as unknown as Component;
const DropdownMenu = UDropdownMenu as unknown as Component;
const Checkbox = UCheckbox as unknown as Component;

export type SortableHeaderFn<T> = ((context: HeaderContext<T, unknown>) => ReturnType<typeof h>) & {
  /** Plain label reused by mobile table cards without rendering a sort button. */
  label?: string;
};

/**
 * A column header that sorts its column. Only for tables that hold all their rows: with pages from
 * the server it would sort just the page on screen, so those use a plain text header.
 */
export function createSortableHeader<T>(label: string, button: object, props: Pick<ButtonProps, "size"> = {}): SortableHeaderFn<T> {
  const render: SortableHeaderFn<T> = ({ column }: HeaderContext<T, unknown>) => {
    const sorted = (column as Column<T>).getIsSorted();
    return h(button as Component, {
      ...props,
      label,
      "color": "neutral",
      "variant": "ghost",
      "class": "-mx-2.5 font-semibold text-muted",
      "trailingIcon": sorted === "asc"
        ? "i-lucide-arrow-up"
        : sorted === "desc"
          ? "i-lucide-arrow-down"
          : "i-lucide-chevrons-up-down",
      "aria-label": useNuxtApp().$i18n.t("common.table.sort", { column: label }),
      "onClick": () => column.toggleSorting(sorted === "asc"),
    });
  };
  render.label = label;
  return render;
}

/** Plain text label of a table column, used for mobile card field captions. */
export function getTableColumnLabel<T>(column: TableColumn<T>): string {
  if (typeof column.header === "string") return column.header;
  if (typeof column.header === "function" && "label" in column.header) {
    const label = (column.header as SortableHeaderFn<T>).label;
    if (typeof label === "string") return label;
  }
  return "";
}

/** The first column: a box to choose rows with `v-model:row-selection`. Pass `:get-row-id` as well. */
export function createSelectColumn<T>(labels: { all: string; one: (row: T) => string }): TableColumn<T> {
  return {
    id: "select",
    enableSorting: false,
    meta: {
      class: { th: "w-12", td: "w-12" },
    },
    header: ({ table }) => h(Checkbox, {
      "modelValue": table.getIsSomePageRowsSelected()
        ? "indeterminate"
        : table.getIsAllPageRowsSelected(),
      "aria-label": labels.all,
      "onUpdate:modelValue": (value: boolean | "indeterminate") => table.toggleAllPageRowsSelected(Boolean(value)),
    }),
    cell: ({ row }) => h(Checkbox, {
      "modelValue": row.getIsSelected(),
      "disabled": !row.getCanSelect(),
      "aria-label": labels.one(row.original),
      "onUpdate:modelValue": (value: boolean | "indeterminate") => row.toggleSelected(Boolean(value)),
    }),
  };
}

/** The last column: a menu of what can be done with the row. Rows without actions show nothing. */
export function createActionsColumn<T>(label: string, items: (row: T) => DropdownMenuItem[][]): TableColumn<T> {
  return {
    id: "actions",
    header: () => h("span", { class: "sr-only" }, label),
    enableSorting: false,
    meta: {
      class: { th: "w-14", td: "text-end" },
    },
    cell: ({ row }) => {
      const actions = items(row.original);
      if (actions.length === 0) return null;
      return h(DropdownMenu, {
        items: actions satisfies DropdownMenuItem[][],
        arrow: true,
        size: "sm",
        content: { align: "end" },
      }, () => h(Button, {
        "icon": "i-lucide-ellipsis-vertical",
        "color": "neutral",
        "variant": "ghost",
        "size": "sm",
        "aria-label": label,
        "onClick": (event: Event) => event.stopPropagation(),
      }));
    },
  };
}
