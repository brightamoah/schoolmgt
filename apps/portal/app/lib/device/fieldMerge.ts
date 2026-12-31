export function cleanField<T>(value: T): T | null {
  return typeof value === "string"
    ? (value.trim() as T) || null
    : value ?? null;
}

/** The named details, with empty text as null, so two versions can be compared. */
export function pickFields<K extends string, T extends Record<K, unknown>>(names: readonly K[], from: T): Pick<T, K> {
  return Object.fromEntries(names.map(name => [
    name,
    cleanField(from[name]),
  ])) as Pick<T, K>;
}

/** For each detail: the changed one wins over the untouched one. `fields` are those both changed, differently. */
export function mergeFields<K extends string, T extends Record<K, unknown>>(names: readonly K[], base: T, mine: T, theirs: T) {
  const fields: K[] = [];
  const merged = Object.fromEntries(names.map((name) => {
    const [before, here, there] = [
      cleanField(base[name]),
      cleanField(mine[name]),
      cleanField(theirs[name]),
    ];
    if (here !== before && there !== before && here !== there) fields.push(name);
    return [
      name,
      here === before
        ? there
        : here,
    ];
  })) as T;
  return { merged, fields };
}

/** Everything put together, with `theirs` for the details where the person chose that. */
export function chooseFields<K extends string, T extends Record<K, unknown>>(
  { merged, theirs, fields }: { merged: T; theirs: T; fields: K[] },
  keepMine: Set<string>,
): T {
  return {
    ...merged,
    ...Object.fromEntries(fields.filter(field => !keepMine.has(field)).map(field => [field, theirs[field]])),
  };
}
