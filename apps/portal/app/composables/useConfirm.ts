import { AppConfirmDialog } from "#components";

export type ConfirmType = "confirm" | "delete" | "warning" | "info" | "success";

export interface ConfirmOptions {
  /** Sets the icon, colour and default texts. `delete` for anything removed, `warning` for risky changes. */
  type?: ConfirmType;
  title?: string;
  description?: string;
  /** Facts to check before agreeing, such as the learner and the amount of a payment. */
  details?: { label: string; value: string }[];
  icon?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  showCancel?: boolean;
  /**
   * Runs while the dialog stays open with a loading button. A falsy answer (what `run()` returns
   * after a failure) keeps the dialog open so people can try again or cancel.
   */
  action?: () => Promise<unknown>;
}

/** Opens a confirmation dialog and resolves to `true` only when the user confirms. */
export function useConfirm() {
  const overlay = useOverlay();
  const dialog = overlay.create(AppConfirmDialog);

  return async (options: ConfirmOptions): Promise<boolean> => {
    const instance = dialog.open(options);
    return (await instance.result) === true;
  };
}

/**
 * Asks before an edit is saved: `if (!(await confirmSave(course.name))) return;`. Leave the name out
 * for settings that belong to the whole school. Creating something new needs no confirmation.
 */
export function useConfirmSave() {
  const confirm = useConfirm();
  const { t } = useI18n();

  return (name?: string, details?: ConfirmOptions["details"]): Promise<boolean> => confirm({
    icon: "i-lucide-save",
    title: name
      ? t("confirm.save.title", { name })
      : t("confirm.save.settingsTitle"),
    description: name
      ? t("confirm.save.description")
      : t("confirm.save.settingsDescription"),
    confirmLabel: t("common.save"),
    details,
  });
}
