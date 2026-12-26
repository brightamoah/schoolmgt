import type { ServerToast, ServerToastKind } from "@athena/contracts";
import { withServerToastSchema } from "@athena/contracts";

const looks: Record<ServerToastKind, { icon: string; color: "success" | "error" | "warning" }> = {
  success: { icon: "i-lucide-circle-check", color: "success" },
  deleted: { icon: "i-lucide-trash-2", color: "success" },
  warning: { icon: "i-lucide-triangle-alert", color: "warning" },
  failed: { icon: "i-lucide-circle-alert", color: "error" },
};

/**
 * Shows the toast the server wrote for its answer. `show` is also for the few things that never
 * reach the server, such as copying to the clipboard.
 */
export function useServerToast() {
  const toast = useToast();
  const { t } = useI18n();

  function show({ kind, title, description }: ServerToast) {
    toast.add({ title, description, ...looks[kind] });
  }

  /** Shows the toast in a successful answer; does nothing when the server sent none. */
  function showResult(answer: unknown) {
    const result = withServerToastSchema.safeParse(answer);
    if (result.success) show(result.data.toast);
  }

  /** Shows the toast in a failed answer, or says that the server could not be reached. */
  function showError(error: unknown) {
    const answer = (error as { data?: { data?: unknown } } | null)?.data;
    const result = withServerToastSchema.safeParse(answer?.data);
    if (result.success) {
      show(result.data.toast);
      return;
    }
    const reason = answer
      ? "server"
      : "offline";
    show({
      kind: "failed",
      title: t(`toasts.failed.${reason}.title`),
      description: t(`toasts.failed.${reason}.description`),
    });
  }

  return { show, showResult, showError };
}
