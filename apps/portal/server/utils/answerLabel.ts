const LABEL_FIELDS = [
  "name",
  "title",
  "learner_name",
  "class_name",
  "invoice_number",
  "receipt_number",
  "reference",
  "email",
] as const;

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value
    ? value.slice(0, 200)
    : null;
}

/** A readable name for what changed, taken from the answer the browser gets. */
export function answerLabel(answer: unknown): string | null {
  const data = record(record(answer)["data"]);
  const person = [data["first_name"], data["last_name"]].filter(Boolean).join(" ");
  if (person) return text(person);
  for (const field of LABEL_FIELDS) {
    const label = text(data[field]);
    if (label) return label;
  }
  return null;
}
