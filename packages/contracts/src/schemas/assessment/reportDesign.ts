import { z } from "zod";
import { apiEnvelopeSchema, institutionScopeSchema, optionalTextSchema, uuidV7Schema } from "../common";

/** Built-in Ghanaian & West African terminal report layouts plus a drag-and-drop custom builder. */
export const reportCardTemplateSchema = z.enum([
  "royal",
  "classic",
  "minimal",
  "executive",
  "formal",
  "custom",
]);
export type ReportCardTemplate = z.infer<typeof reportCardTemplateSchema>;

export const reportCardHeaderStyleSchema = z.enum([
  "banner",
  "centered",
  "horizontal",
  "formal_bar",
]);
export type ReportCardHeaderStyle = z.infer<typeof reportCardHeaderStyleSchema>;

export const reportCardTableStyleSchema = z.enum([
  "boxed",
  "lined",
  "dark_header",
]);
export type ReportCardTableStyle = z.infer<typeof reportCardTableStyleSchema>;

export const reportCardSectionIdSchema = z.enum([
  "student_info",
  "subjects_table",
  "summary",
  "performance_chart",
  "grading_scale",
  "behaviour",
  "remarks",
]);
export type ReportCardSectionId = z.infer<typeof reportCardSectionIdSchema>;

export const ALL_REPORT_CARD_SECTIONS: readonly ReportCardSectionId[] = reportCardSectionIdSchema.options;

export const reportCardSectionItemSchema = z.object({
  id: reportCardSectionIdSchema,
  visible: z.boolean(),
});
export type ReportCardSectionItem = z.infer<typeof reportCardSectionItemSchema>;

const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i).nullable();

function makeSections(
  order: readonly ReportCardSectionId[],
  hidden: readonly ReportCardSectionId[] = [],
): ReportCardSectionItem[] {
  const hiddenSet = new Set<ReportCardSectionId>(hidden);
  const seen = new Set<ReportCardSectionId>();
  const list: ReportCardSectionItem[] = [];
  for (const id of order) {
    if (seen.has(id)) continue;
    seen.add(id);
    list.push({ id, visible: !hiddenSet.has(id) });
  }
  for (const id of ALL_REPORT_CARD_SECTIONS) {
    if (seen.has(id)) continue;
    list.push({ id, visible: !hiddenSet.has(id) });
  }
  return list;
}

const reportCardDesignFields = {
  template: reportCardTemplateSchema,
  header_style: reportCardHeaderStyleSchema,
  table_style: reportCardTableStyleSchema,
  /** `#rrggbb`, or null to follow the template / school colour. */
  accent_color: hexColorSchema,
  /** Secondary highlight `#rrggbb` (gold rule, secondary chart series), or null for template default. */
  secondary_color: hexColorSchema,
  /** Optional custom sheet heading (e.g. "STUDENT REPORT SHEET" or "TERMINAL REPORT SHEET"). */
  heading: optionalTextSchema(60),
  show_logo: z.boolean(),
  show_photo: z.boolean(),
  show_watermark: z.boolean(),
  show_contact: z.boolean(),
  show_signatures: z.boolean(),
  alternating_rows: z.boolean().default(false),
  sections: z
    .array(reportCardSectionItemSchema)
    .min(1)
    .max(ALL_REPORT_CARD_SECTIONS.length),
};

export const reportCardDesignSchema = z.object(reportCardDesignFields);
export type ReportCardDesign = z.infer<typeof reportCardDesignSchema>;

export type ReportCardPresetKey = Exclude<ReportCardTemplate, "custom">;

/** Five distinct institutional terminal report templates inspired by Ghanaian school sheets. */
export const REPORT_CARD_TEMPLATE_PRESETS: Record<ReportCardPresetKey, ReportCardDesign> = {
  royal: {
    template: "royal",
    header_style: "banner",
    table_style: "boxed",
    accent_color: "#3b1366",
    secondary_color: "#b78828",
    heading: null,
    show_logo: true,
    show_photo: true,
    show_watermark: true,
    show_contact: true,
    show_signatures: true,
    alternating_rows: false,
    sections: makeSections([
      "student_info",
      "subjects_table",
      "grading_scale",
      "performance_chart",
      "summary",
      "behaviour",
      "remarks",
    ]),
  },
  classic: {
    template: "classic",
    header_style: "centered",
    table_style: "boxed",
    accent_color: "#1b4332",
    secondary_color: "#b07d1a",
    heading: null,
    show_logo: true,
    show_photo: true,
    show_watermark: true,
    show_contact: true,
    show_signatures: true,
    alternating_rows: false,
    sections: makeSections([
      "student_info",
      "subjects_table",
      "grading_scale",
      "performance_chart",
      "summary",
      "behaviour",
      "remarks",
    ]),
  },
  minimal: {
    template: "minimal",
    header_style: "centered",
    table_style: "lined",
    accent_color: "#3f6212",
    secondary_color: "#d97706",
    heading: null,
    show_logo: true,
    show_photo: true,
    show_watermark: false,
    show_contact: true,
    show_signatures: true,
    alternating_rows: false,
    sections: makeSections([
      "student_info",
      "subjects_table",
      "grading_scale",
      "performance_chart",
      "summary",
      "behaviour",
      "remarks",
    ]),
  },
  executive: {
    template: "executive",
    header_style: "horizontal",
    table_style: "dark_header",
    accent_color: "#1e293b",
    secondary_color: "#c2922c",
    heading: null,
    show_logo: true,
    show_photo: true,
    show_watermark: true,
    show_contact: true,
    show_signatures: true,
    alternating_rows: true,
    sections: makeSections([
      "student_info",
      "subjects_table",
      "grading_scale",
      "performance_chart",
      "summary",
      "behaviour",
      "remarks",
    ]),
  },
  formal: {
    template: "formal",
    header_style: "formal_bar",
    table_style: "dark_header",
    accent_color: "#111827",
    secondary_color: "#15803d",
    heading: null,
    show_logo: true,
    show_photo: true,
    show_watermark: false,
    show_contact: true,
    show_signatures: true,
    alternating_rows: false,
    sections: makeSections(
      [
        "student_info",
        "subjects_table",
        "summary",
        "grading_scale",
        "behaviour",
        "remarks",
        "performance_chart",
      ],
      ["performance_chart"],
    ),
  },
};

export const DEFAULT_REPORT_CARD_DESIGN: ReportCardDesign = REPORT_CARD_TEMPLATE_PRESETS.royal;

/** Guarantees every section exists once in order and fills in defaults for stored or partial designs. */
export function normalizeReportCardDesign(raw?: Partial<ReportCardDesign> | null): ReportCardDesign {
  const baseTemplate = raw?.template && raw.template !== "custom"
    ? REPORT_CARD_TEMPLATE_PRESETS[raw.template]
    : DEFAULT_REPORT_CARD_DESIGN;

  const seen = new Set<ReportCardSectionId>();
  const sections: ReportCardSectionItem[] = [];
  for (const item of raw?.sections ?? baseTemplate.sections) {
    if (!ALL_REPORT_CARD_SECTIONS.includes(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    sections.push({
      id: item.id,
      visible: Boolean(item.visible),
    });
  }
  for (const item of baseTemplate.sections) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    sections.push({ id: item.id, visible: item.visible });
  }

  return {
    template: raw?.template ?? baseTemplate.template,
    header_style: raw?.header_style ?? baseTemplate.header_style,
    table_style: raw?.table_style ?? baseTemplate.table_style,
    accent_color: raw?.accent_color !== undefined
      ? raw.accent_color
      : baseTemplate.accent_color,
    secondary_color: raw?.secondary_color !== undefined
      ? raw.secondary_color
      : baseTemplate.secondary_color,
    heading: raw?.heading?.trim() || null,
    show_logo: raw?.show_logo ?? baseTemplate.show_logo,
    show_photo: raw?.show_photo ?? baseTemplate.show_photo,
    show_watermark: raw?.show_watermark ?? baseTemplate.show_watermark,
    show_contact: raw?.show_contact ?? baseTemplate.show_contact,
    show_signatures: raw?.show_signatures ?? baseTemplate.show_signatures,
    alternating_rows: raw?.alternating_rows ?? baseTemplate.alternating_rows,
    sections,
  };
}

export const reportCardDesignResponseSchema = apiEnvelopeSchema(reportCardDesignSchema);

export const saveReportCardDesignRequestSchema = z.object({
  institution_id: uuidV7Schema,
  ...reportCardDesignFields,
});
export type SaveReportCardDesignInput = z.input<typeof saveReportCardDesignRequestSchema>;

export const saveReportCardDesignWithTenantRequestSchema = z.object({
  ...institutionScopeSchema.shape,
  ...reportCardDesignFields,
});
