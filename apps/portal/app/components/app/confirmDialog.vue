<script lang="ts" setup>
import type { ConfirmOptions, ConfirmType } from "~/composables/useConfirm";

// The one confirmation dialog, opened through `useConfirm()`. Nuxt UI has no confirm primitive; this
// composes UModal, UIcon and UButton.
const {
  type = "confirm",
  title,
  description,
  details = [],
  icon,
  confirmLabel,
  cancelLabel,
  showCancel = true,
  action,
} = defineProps<ConfirmOptions>();

const emit = defineEmits<{
  close: [confirmed: boolean];
}>();

const { t } = useI18n();

type Look = {
  icon: string;
  iconClass: string;
  color: "primary" | "error" | "warning" | "info" | "success";
  confirmIcon?: string;
};

const looks: Record<ConfirmType, Look> = {
  confirm: {
    icon: "i-lucide-circle-help",
    iconClass: "text-primary",
    color: "primary",
    confirmIcon: "i-lucide-circle-check-big",
  },
  delete: {
    icon: "i-lucide-trash-2",
    iconClass: "text-error",
    color: "error",
    confirmIcon: "i-lucide-trash-2",
  },
  warning: {
    icon: "i-lucide-triangle-alert",
    iconClass: "text-warning",
    color: "warning",
    confirmIcon: "i-lucide-triangle-alert",
  },
  info: {
    icon: "i-lucide-info",
    iconClass: "text-info",
    color: "info",
  },
  success: {
    icon: "i-lucide-circle-check-big",
    iconClass: "text-success",
    color: "success",
  },
};

const look = computed<Look>(() => looks[type]);
const heading = computed<string>(() => title ?? t(`confirm.${type}.title`));
const body = computed<string>(() => description ?? t(`confirm.${type}.description`));
const hasCancel = computed<boolean>(() => showCancel && type !== "info" && type !== "success");

const busy = ref<boolean>(false);
const confirmButton = useTemplateRef<{ $el: HTMLElement }>("confirmButton");

/** Pressing Enter by habit must not delete: risky types start on Cancel, the first button. */
function chooseFocus(event: Event) {
  if (type === "delete" || type === "warning") return;
  event.preventDefault();
  confirmButton.value?.$el.focus();
}

function cancel() {
  if (!busy.value) emit("close", false);
}

async function accept() {
  if (busy.value) return;
  if (!action) {
    emit("close", true);
    return;
  }
  busy.value = true;
  try {
    // A failed action keeps the dialog open, so it can be tried again.
    if (await action()) emit("close", true);
  }
  finally {
    busy.value = false;
  }
}
</script>

<template>
  <UModal
    :title="heading"
    :description="body"
    :close="false"
    :dismissible="!busy"
    :content="{ onOpenAutoFocus: chooseFocus }"
    :ui="{ content: 'max-w-md' }"
    @update:open="(open: boolean) => !open && cancel()"
  >
    <template #content>
      <div class="flex flex-col items-center gap-5 overflow-y-auto p-6 text-center sm:p-8">
        <UIcon
          :name="icon ?? look.icon"
          class="size-14 shrink-0"
          :class="look.iconClass"
        />

        <div
          class="space-y-2"
          aria-hidden="true"
        >
          <p class="text-xl font-semibold tracking-tight text-balance text-highlighted">
            {{ heading }}
          </p>

          <p class="max-w-sm text-base text-pretty text-muted">
            {{ body }}
          </p>
        </div>

        <dl
          v-if="details.length > 0"
          class="w-full divide-y divide-default border-y border-default text-sm"
        >
          <div
            v-for="detail in details"
            :key="detail.label"
            class="flex items-baseline justify-between gap-4 py-2.5"
          >
            <dt class="text-muted">
              {{ detail.label }}
            </dt>

            <dd class="min-w-0 text-end font-semibold break-words text-highlighted">
              {{ detail.value }}
            </dd>
          </div>
        </dl>

        <div class="flex w-full gap-3 max-sm:flex-col-reverse">
          <UButton
            v-if="hasCancel"
            :label="cancelLabel ?? t('common.cancel')"
            color="neutral"
            variant="outline"
            size="lg"
            block
            class="sm:flex-1"
            :disabled="busy"
            @click="cancel"
          />

          <UButton
            ref="confirmButton"
            :label="confirmLabel ?? t(`confirm.${type}.action`)"
            :color="look.color"
            :leading-icon="look.confirmIcon"
            :loading="busy"
            size="lg"
            block
            class="sm:flex-1"
            @click="accept"
          />
        </div>
      </div>
    </template>
  </UModal>
</template>
