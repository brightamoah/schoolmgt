export const id = n => `0190f2b4-7c1a-7d3e-8f00-${String(n).padStart(12, "0")}`;

const WORDS = {
  first_name: ["Ama", "Kofi", "Esi"],
  last_name: ["Mensah", "Boateng", "Owusu"],
  class_name: ["Basic 4 Gold"],
  level_name: ["Basic 4"],
  name: ["Basic 4 Gold", "Integrated Science", "Social Studies"],
  title: ["Sports day", "Term 1 fees", "Reading week"],
};

function text(definition, key, index) {
  const format = definition.format ?? (definition.checks ?? []).map(check => check._zod.def.format).find(name => name && name !== "regex");
  if (/uuid|guid/.test(format ?? "") || /(?:^|_)id$/.test(key)) return id(700 + index);
  if (format === "datetime" || key.endsWith("_at")) return "2026-12-29T08:00:00.000Z";
  if (format === "email") return "ama.mensah@akoma.localhost";
  if (format === "date" || /_on$|^date|^from$|^to$/.test(key)) return `2026-12-${20 + index}`;
  if (key === "month") return `2026-${String(8 + index).padStart(2, "0")}`;
  if (key === "currency") return "GHS";
  if (key === "timezone") return "UTC";
  if (/phone/.test(key)) return "+233244000111";
  if (/time/.test(key)) return "08:00";
  return WORDS[key]?.[index % WORDS[key].length] ?? "Example text";
}

/** Valid data for a Zod schema, enough to show a page. */
export function madeUp(schema, key = "", index = 0) {
  const definition = schema?._zod?.def;
  if (!definition) return null;
  switch (definition.type) {
    case "object":
      return Object.fromEntries(Object.entries(definition.shape).map(([name, value]) => [
        name,
        madeUp(value, name, index),
      ]));
    case "array":
      return Array.from({ length: 3 }, (_, item) => madeUp(definition.element, key, item));
    case "nullable":
    case "optional":
    case "default":
    case "prefault":
    case "readonly":
    case "nonoptional":
    case "catch":
      return madeUp(definition.innerType, key, index);
    case "enum": {
      const values = Object.values(definition.entries);
      return values[index % values.length];
    }
    case "literal": return definition.values[0];
    case "union": return madeUp(definition.options[0], key, index);
    case "pipe": return madeUp(definition.in, key, index);
    case "lazy": return madeUp(definition.getter(), key, index);
    case "record": return {};
    case "boolean": return true;
    case "int":
    case "number":
      if (/minor/.test(key)) return 125_000 * (index + 1);
      return /rate|average|percent/.test(key)
        ? 82.5
        : index + 1;
    case "string": return text(definition, key, index);
    default: return null;
  }
}
