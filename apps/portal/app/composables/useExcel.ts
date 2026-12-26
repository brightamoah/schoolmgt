import type { TemplateMessages, TemplateWorkbook } from "~/utils/workbookWriter";

/** The school's colour for the headings, darkened until white text reads well on it (WCAG AA). */
function headingColor(): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const color = getComputedStyle(document.documentElement).getPropertyValue("--ui-color-primary-700").trim();
  if (!context || !color) return "27272A";
  // The canvas turns any CSS colour, such as `oklch()`, into plain red, green and blue.
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  let rgb = [
    ...context.getImageData(0, 0, 1, 1).data.slice(0, 3),
  ];
  const luminance = () => rgb
    .map(value => value / 255)
    .map(value => value <= 0.04045
      ? value / 12.92
      : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
  while (1.05 / (luminance() + 0.05) < 4.5) rgb = rgb.map(value => Math.floor(value * 0.9));
  return rgb.map(value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Saves designed Excel files in the school's colour, with their messages in the page's language. */
export function useExcel() {
  const { t } = useI18n();

  const messages = computed<TemplateMessages>(() => ({
    invalid: t("spreadsheet.checks.invalid"),
    list: t("spreadsheet.checks.list"),
    date: t("spreadsheet.checks.date"),
    number: (min, max) => t("spreadsheet.checks.number", { min, max }),
    code: t("spreadsheet.checks.code"),
    long: max => t("spreadsheet.checks.long", { max }),
  }));

  async function save(workbook: Pick<TemplateWorkbook, "sheets" | "guide">, name: string) {
    const file = await buildWorkbook({
      ...workbook,
      messages: messages.value,
      color: headingColor(),
    });
    downloadFile(file, `${name}-${todayIsoDate()}.xlsx`);
  }

  return { save };
}
