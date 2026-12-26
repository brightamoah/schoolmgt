import type { EducationStage, EducationSystem } from "@athena/contracts";
import {
  catalogCodeSchema,
  defaultStages,
  defaultVocabulary,
  educationSystemSchema,
  institutionTypeSchema,
  levelDraftSchema,
  stageCatalog,
  stageStyles,
  suggestCalendarStructure,
  suggestLevels,
  suggestProgrammes,
  systemStages,
} from "@athena/contracts";
import { describe, expect, it } from "vitest";

function names(system: EducationSystem, stages: EducationStage[], styles = {}) {
  return suggestLevels(system, stages, styles).map(level => level.name);
}

describe("stage catalogue", () => {
  it("only has valid level drafts and valid codes", () => {
    for (const system of educationSystemSchema.options) {
      for (const styles of Object.values(stageCatalog[system])) {
        for (const style of styles ?? []) {
          for (const level of style.levels) {
            expect(catalogCodeSchema.safeParse(level.code).success, `${system}/${style.key}/${level.code}`).toBe(true);
            expect(levelDraftSchema.safeParse(level).success, `${system}/${style.key}/${level.code}`).toBe(true);
          }
        }
      }
    }
  });

  it("keeps codes unique across every stage of a system with the default styles", () => {
    for (const system of educationSystemSchema.options) {
      const codes = suggestLevels(system, systemStages(system)).map(level => level.code);
      expect(new Set(codes).size, system).toBe(codes.length);
    }
  });

  it("keeps codes unique whichever style each stage uses", () => {
    for (const system of educationSystemSchema.options) {
      const stages = systemStages(system);
      for (const stage of stages) {
        for (const style of stageStyles(system, stage)) {
          const codes = suggestLevels(system, stages, { [stage]: style.key }).map(level => level.code);
          expect(new Set(codes).size, `${system}/${stage}/${style.key}`).toBe(codes.length);
        }
      }
    }
  });
});

describe("ghana (GES)", () => {
  it("runs a basic school from creche to JHS", () => {
    const stages = defaultStages("ghana", "basic");
    expect(stages).toEqual([
      "creche",
      "nursery",
      "kindergarten",
      "primary",
      "lower_secondary",
    ]);
    expect(names("ghana", stages)).toEqual([
      "Creche",
      "Nursery 1",
      "Nursery 2",
      "KG 1",
      "KG 2",
      "Primary 1",
      "Primary 2",
      "Primary 3",
      "Primary 4",
      "Primary 5",
      "Primary 6",
      "JHS 1",
      "JHS 2",
      "JHS 3",
    ]);
  });

  it("supports Basic 1–9 numbering", () => {
    const levels = suggestLevels("ghana", ["primary", "lower_secondary"], { primary: "basic", lower_secondary: "basic" });
    expect(levels.map(level => level.code)).toEqual([
      "B1",
      "B2",
      "B3",
      "B4",
      "B5",
      "B6",
      "B7",
      "B8",
      "B9",
    ]);
    expect(levels.at(-1)).toMatchObject({ name: "Basic 9", external_exam: "BECE" });
  });

  it("treats a senior high school as standalone, with WASSCE and semesters", () => {
    const stages = defaultStages("ghana", "secondary");
    expect(stages).toEqual(["upper_secondary"]);
    expect(suggestLevels("ghana", stages).at(-1)).toMatchObject({ name: "SHS 3", external_exam: "WASSCE" });
    expect(suggestCalendarStructure("ghana", "secondary", stages)).toBe("semesters");
    expect(suggestCalendarStructure("ghana", "basic", defaultStages("ghana", "basic"))).toBe("terms");
    expect(suggestProgrammes("ghana", stages).map(programme => programme.name)).toContain("General Science");
  });

  it("lets JHS and SHS both use Form 1–3 without clashing codes", () => {
    const levels = suggestLevels("ghana", ["lower_secondary", "upper_secondary"], {
      lower_secondary: "form",
      upper_secondary: "form",
    });
    expect(levels.map(level => level.name)).toEqual([
      "Form 1",
      "Form 2",
      "Form 3",
      "Form 1",
      "Form 2",
      "Form 3",
    ]);
    expect(new Set(levels.map(level => level.code)).size).toBe(6);
  });

  it("uses Level 100–400 for universities", () => {
    expect(names("ghana", defaultStages("ghana", "university"))).toEqual([
      "Level 100",
      "Level 200",
      "Level 300",
      "Level 400",
    ]);
  });

  it("suggests Ghanaian wording", () => {
    expect(defaultVocabulary("ghana", "basic")).toEqual({ level_term: "class", group_term: "stream", subject_term: "subject" });
    expect(defaultVocabulary("ghana", "secondary").level_term).toBe("form");
  });
});

describe("international systems", () => {
  it("maps British year groups with sixth form", () => {
    expect(names("british", defaultStages("british", "secondary"))).toEqual([
      "Year 7",
      "Year 8",
      "Year 9",
      "Year 10",
      "Year 11",
      "Year 12",
      "Year 13",
    ]);
  });

  it("maps American grades K–12", () => {
    const levels = names("american", [
      "kindergarten",
      "primary",
      "lower_secondary",
      "upper_secondary",
    ]);
    expect(levels[0]).toBe("Kindergarten");
    expect(levels.at(-1)).toBe("Grade 12");
    expect(levels).toHaveLength(13);
  });

  it("maps the francophone cycle", () => {
    expect(names("francophone", ["primary"])).toEqual(["CP", "CE1", "CE2", "CM1", "CM2"]);
    expect(suggestLevels("francophone", ["upper_secondary"]).at(-1)?.external_exam).toBe("Baccalauréat");
  });

  it("suggests nothing for a custom system", () => {
    expect(suggestLevels("custom", ["primary"])).toEqual([]);
    expect(suggestProgrammes("custom", ["upper_secondary"])).toEqual([]);
  });

  it("gives every institution type a calendar suggestion", () => {
    for (const type of institutionTypeSchema.options) {
      expect(suggestCalendarStructure("custom", type, [])).toBeTruthy();
    }
  });
});
