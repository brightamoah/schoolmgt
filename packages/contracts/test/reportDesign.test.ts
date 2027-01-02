import { describe, expect, it } from "vitest";
import {
  ALL_REPORT_CARD_SECTIONS,
  DEFAULT_REPORT_CARD_DESIGN,
  normalizeReportCardDesign,
  REPORT_CARD_TEMPLATE_PRESETS,
  reportCardDesignSchema,
} from "../src";

describe("reportCardDesignSchema", () => {
  it("accepts every built-in template preset", () => {
    for (const preset of Object.values(REPORT_CARD_TEMPLATE_PRESETS)) {
      const parsed = reportCardDesignSchema.parse(preset);
      expect(parsed.sections).toHaveLength(ALL_REPORT_CARD_SECTIONS.length);
    }
  });

  it("normalizes missing or partial designs and appends missing sections", () => {
    expect(normalizeReportCardDesign(null)).toEqual(DEFAULT_REPORT_CARD_DESIGN);

    const custom = normalizeReportCardDesign({
      template: "custom",
      header_style: "formal_bar",
      table_style: "lined",
      alternating_rows: true,
      sections: [
        { id: "remarks", visible: true },
        { id: "subjects_table", visible: true },
      ],
    });

    expect(custom.template).toBe("custom");
    expect(custom.header_style).toBe("formal_bar");
    expect(custom.alternating_rows).toBe(true);
    expect(custom.sections.map(item => item.id).slice(0, 2)).toEqual(["remarks", "subjects_table"]);
    expect(custom.sections).toHaveLength(ALL_REPORT_CARD_SECTIONS.length);
  });

  it("rejects invalid hex colours", () => {
    const result = reportCardDesignSchema.safeParse({
      ...DEFAULT_REPORT_CARD_DESIGN,
      accent_color: "purple",
    });
    expect(result.success).toBe(false);
  });
});
