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

  /** The toast in a failed answer, or one that says the server could not be reached. */
  function describeError(error: unknown): ServerToast {
    const answer = (error as { data?: { data?: unknown } } | null)?.data;
    const result = withServerToastSchema.safeParse(answer?.data);
    if (result.success) return result.data.toast;
    const reason = answer
      ? "server"
      : "offline";
    return {
      kind: "failed",
      title: t(`toasts.failed.${reason}.title`),
      description: t(`toasts.failed.${reason}.description`),
    };
  }

  function showError(error: unknown) {
    show(describeError(error));
  }

  return {
    show,
    showResult,
    showError,
    describeError,
  };
}
