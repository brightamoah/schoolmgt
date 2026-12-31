import type { RequestChange } from "~/lib/device/requestChange";
import { keptFile } from "~/lib/device/requestChange";

export type RequestSaved<T>
  /** The school has it. `result` is null when another tab sent it. */
  = { state: "sent"; result: T | null }
  /** It waits on this device. */
    | { state: "kept" }
    | { state: "refused"; code: string; title: string; description: string };

/**
 * Saves something that also works without internet, and says what became of it: the server's toast, or that it
 * is kept on this device. Errors of a browser that keeps nothing are thrown, as with any request.
 */
export function useSaveRequest() {
  const { saveRequest } = useOffline();
  const { show, showResult, showError } = useServerToast();
  const savedOnDevice = useSavedOnDevice();
  const { t } = useI18n();

  async function submit<T>(target: string, change: RequestChange): Promise<RequestSaved<T>> {
    const outcome = await saveRequest(target, change);
    if (!outcome) {
      const result = await $fetch<unknown>(change.path, {
        method: change.method,
        body: change.file
          ? keptFile(change.file)
          : change.body,
      });
      showResult(result);
      return { state: "sent", result: result as T };
    }
    if (outcome === "sending") {
      return {
        state: "refused",
        code: "SENDING",
        title: t("offline.onItsWay.title"),
        description: t("offline.onItsWay.description"),
      };
    }
    if (outcome.state === "sent") {
      showResult(outcome.result);
      return { state: "sent", result: outcome.result as T | null };
    }
    if (outcome.state === "waiting") {
      savedOnDevice.show();
      return { state: "kept" };
    }
    const problem = outcome.change.problem;
    return {
      state: "refused",
      code: problem?.code ?? "",
      title: problem?.title ?? t("toasts.failed.server.title"),
      description: problem?.description ?? t("toasts.failed.server.description"),
    };
  }

  /** The same for a page without a form, where a refusal is shown as a toast too. Null when it was refused. */
  async function run<T>(target: string, change: RequestChange): Promise<Exclude<RequestSaved<T>, { state: "refused" }> | null> {
    try {
      const saved = await submit<T>(target, change);
      if (saved.state !== "refused") return saved;
      show({ kind: "failed", title: saved.title, description: saved.description });
    }
    catch (error) {
      showError(error);
    }
    return null;
  }

  return { submit, run };
}
