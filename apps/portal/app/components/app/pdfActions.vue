<script lang="ts" setup>
import type { PdfOptions } from "~/lib/pdf";

/** Saves or prints the documents on this page as a PDF made by the app, not by the browser's print window. */
const { sheets, name, options = {}, disabled = false, compact = false } = defineProps<{
  /** A selector for the documents, each of which starts on a new page. */
  sheets: string;
  /** The file's name, without `.pdf`. */
  name: string;
  options?: Omit<PdfOptions, "title" | "onProgress">;
  disabled?: boolean;
  /** Icons only, where there is little room. */
  compact?: boolean;
}>();

const { t } = useI18n();
const { show } = useServerToast();
const { online } = useOffline();

const busy = ref<"save" | "print" | null>(null);
const progress = ref<string>("");

async function create(): Promise<Blob | null> {
  const found = [
    ...document.querySelectorAll<HTMLElement>(sheets),
  ];
  if (found.length === 0) return null;
  const { createPdf } = await import("~/lib/pdf");
  return createPdf(found, {
    ...options,
    title: name,
    onProgress: (done, total) => {
      progress.value = total > 1
        ? t("common.pdf.progress", { done, total })
        : "";
    },
  });
}

async function run(action: "save" | "print") {
  // Opened now, because browsers block windows that open later than the click.
  const tab = action === "print"
    ? window.open("", "_blank")
    : null;
  busy.value = action;
  try {
    const file = await create();
    if (!file) {
      tab?.close();
      return;
    }
    const url = URL.createObjectURL(file);
    if (tab) {
      tab.location.href = url;
    }
    else {
      const link = document.createElement("a");
      link.href = url;
      link.download = `${name.replace(/[\\/:*?"<>|]+/g, "-").trim()}.pdf`;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  catch (error) {
    tab?.close();
    console.error("The PDF could not be made", error);
    show({
      kind: "failed",
      title: t("common.pdf.failed.title"),
      description: t("common.pdf.failed.description"),
    });
  }
  finally {
    busy.value = null;
    progress.value = "";
  }
}
</script>

<template>
  <div class="flex items-center gap-2 print:hidden">
    <UButton
      :label="compact ? undefined : t('common.print')"
      :aria-label="t('common.print')"
      icon="i-lucide-printer"
      color="neutral"
      variant="outline"
      :disabled="disabled || !online || busy !== null"
      :loading="busy === 'print'"
      @click="run('print')"
    />

    <UButton
      :label="progress || t('common.pdf.download')"
      icon="i-lucide-download"
      :color="compact ? 'neutral' : 'primary'"
      :variant="compact ? 'outline' : 'solid'"
      :disabled="disabled || !online || busy !== null"
      :loading="busy === 'save'"
      @click="run('save')"
    />
  </div>
</template>
