import type { ClassGroup, EducationLevel, YearMoveDecision } from "@athena/contracts";

/** Where a class, or one learner of it, goes. Graduates leave; `later` keeps someone where they are. */
export type YearMoveChoice = `promoted:${string}` | `repeated:${string}` | "graduated" | "later";

type MoveClass = Pick<ClassGroup, "id" | "name" | "code" | "level_id">;
type MoveLevel = Pick<EducationLevel, "id" | "name">;

/** `Basic 4 Gold` in level `Basic 4` → `gold`: what tells the classes of one level apart. */
function streamOf(item: MoveClass, level: MoveLevel | undefined): string {
  const name = item.name.trim().toLowerCase();
  const levelName = level?.name.trim().toLowerCase() ?? "";
  return levelName && name.startsWith(levelName)
    ? name.slice(levelName.length).trim()
    : name.replace(/\d+/g, "").trim();
}

/** The class of `levelId` that continues `source`: the same stream, or the only class there is. */
function sameStream(source: MoveClass, levelId: string, levels: MoveLevel[], targets: MoveClass[]): MoveClass | undefined {
  const options = targets.filter(item => item.level_id === levelId);
  const stream = streamOf(source, levels.find(level => level.id === source.level_id));
  const level = levels.find(item => item.id === levelId);
  return options.find(item => streamOf(item, level) === stream)
    ?? (options.length === 1
      ? options[0]
      : undefined);
}

/** A first guess for a class: the next level's class of the same stream, or leaving after the last level. */
export function suggestMove(source: MoveClass, levels: MoveLevel[], targets: MoveClass[]): YearMoveChoice | undefined {
  const position = levels.findIndex(level => level.id === source.level_id);
  if (position === -1) return undefined;
  const next = levels[position + 1];
  if (!next) return "graduated";
  const target = sameStream(source, next.id, levels, targets);
  return target
    ? `promoted:${target.id}`
    : undefined;
}

/** What to send for a class; people who are decided later are left out. */
export function moveDecisions(
  learnerIds: string[],
  forClass: YearMoveChoice | undefined,
  exceptions: Record<string, YearMoveChoice>,
): YearMoveDecision[] {
  return learnerIds.flatMap((learnerId): YearMoveDecision[] => {
    const choice = exceptions[learnerId] ?? forClass;
    if (!choice || choice === "later") return [];
    if (choice === "graduated") {
      return [
        { learner_id: learnerId, outcome: "graduated", class_group_id: null },
      ];
    }
    const [outcome, classGroupId] = choice.split(":") as ["promoted" | "repeated", string];
    return [
      { learner_id: learnerId, outcome, class_group_id: classGroupId },
    ];
  });
}
