import type { AcademicYear, Institution, InvitePeopleResponse, PeriodKind } from "@athena/contracts";
import type { PlannedTerm, SchoolRecords, SetupEntry, SetupKey } from "~/utils/setupSheets";
import { hasBreak, MAX_NEW_ITEMS } from "@athena/contracts";

type Dates = { starts_on: string; ends_on: string };
type Saved = { data: { id: string; name: string; code: string }[] };

/** Where new entries of each list are sent, up to 50 together, and changed ones one by one. */
const lists: Partial<Record<SetupKey, string>> = {
  levels: "/api/academics/levels",
  programmes: "/api/academics/programmes",
  subjects: "/api/academics/courses",
  houses: "/api/learners/houses",
  classes: "/api/academics/classes",
};
/** Invitations are limited to a few each minute, to keep the school's email address trusted. */
const INVITE_PAUSE = 61_000;
const INVITE_TRIES = 4;

export function entryKey(entry: Pick<SetupEntry, "sheet" | "row">): string {
  return `${entry.sheet}:${entry.row}`;
}

/**
 * Saves a setup file in the order its sheets depend on each other. What fails is kept with its
 * reason and the rest goes on; sending the same file again only saves what is still missing.
 */
export function useSetupImport() {
  const { t } = useI18n();
  const { describeError } = useServerToast();
  const { confirmNoBreak } = usePeriodBreaks();

  const saving = ref<boolean>(false);
  const waiting = ref<boolean>(false);
  const done = ref<number>(0);
  const total = ref<number>(0);
  /** By row: empty when it was saved, else why it was not. */
  const outcomes = ref<Map<string, string>>(new Map());

  function settle(entries: SetupEntry[], reason = "") {
    outcomes.value = new Map([
      ...outcomes.value,
      ...entries.map((entry): [string, string] => [
        entryKey(entry),
        reason,
      ]),
    ]);
    done.value = Math.min(total.value, outcomes.value.size);
  }

  /** Runs one request for these rows; false when it failed. */
  async function attempt(entries: SetupEntry[], action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
      settle(entries);
      return true;
    }
    catch (error) {
      settle(entries, describeError(error).description);
      return false;
    }
  }

  /** Terms without a vacation between them need the administrator's own choice. */
  async function confirmBreaks(entries: SetupEntry[], records: SchoolRecords): Promise<boolean> {
    const terms = entries.filter(entry => entry.sheet === "terms" && entry.state !== "blocked");
    const isNew = (term: PlannedTerm) => term.entry?.state === "new" || term.entry?.state === "changed";
    for (const year of new Set(terms.map(entry => entry.references.academic_year_id!))) {
      const planned = plannedTerms(year, terms, records);
      for (const [index, next] of planned.entries()) {
        const previous = planned[index - 1];
        if (!previous || !(isNew(previous) || isNew(next)) || hasBreak(previous, next)) continue;
        if (!(await confirmNoBreak(previous.name, next.name))) return false;
      }
    }
    return true;
  }

  /** Returns the school's id, also when some rows failed; null when a new school was not created. */
  async function save(all: SetupEntry[], records: SchoolRecords, periodKind: PeriodKind): Promise<string | null> {
    const work = all.filter(entry => entry.state === "new" || entry.state === "changed");
    const of = (sheet: SetupKey) => work.filter(entry => entry.sheet === sheet);
    outcomes.value = new Map();
    done.value = 0;
    total.value = work.length;
    saving.value = true;

    // Every entry later sheets can refer to, by what the file calls it.
    const ids = new Map(all.flatMap(entry => entry.id
      ? [
          [`${entry.sheet}|${entry.identity}`, entry.id],
        ]
      : []));
    const stored = storedIdentities(records);
    const idOf = (sheet: SetupKey, identity: string) => ids.get(`${sheet}|${identity}`) ?? stored.get(`${sheet}|${identity}`);

    /** The body with the ids of what it refers to; null when one of those was not saved. */
    function complete(entry: SetupEntry): Record<string, unknown> | null {
      const body = { ...entry.body };
      for (const column of setupSheets[entry.sheet].columns) {
        const identity = entry.references[column.key];
        if (column.kind !== "reference" || !identity) continue;
        const id = idOf(column.sheet!, identity);
        if (!id) return null;
        body[column.key] = id;
      }
      return body;
    }

    try {
      // ── The school and its campuses ──
      const [school] = of("school");
      let institution: Pick<Institution, "id" | "campuses"> | null = records.institution;
      if (school) {
        const saved = await attempt([school], async () => {
          const stages = new Set(of("levels").flatMap(entry => entry.body.stage ?? []));
          const { data } = await $fetch<{ data: Institution }>(school.id
            ? `/api/admin/institutions/${school.id}`
            : "/api/admin/institutions", {
            method: school.id
              ? "PUT"
              : "POST",
            body: school.id
              ? school.body
              : {
                  ...school.body,
                  stages: [...stages],
                },
          });
          institution = data;
        });
        if (!saved && !institution) return null;
      }
      if (!institution) return null;
      const { id: institutionId } = institution;

      // The new main campus goes first: that takes the mark from the old one.
      const campuses = of("campuses").sort((a, b) => Number(b.body.is_main) - Number(a.body.is_main));
      // A new school comes with a main campus, which the first one of the file describes.
      let first = records.institution
        ? undefined
        : institution.campuses.find(campus => campus.is_main)?.id;
      for (const entry of campuses) {
        const id = entry.id ?? first;
        const body = first && !entry.id
          ? { ...entry.body, is_main: true }
          : entry.body;
        first = undefined;
        await attempt([entry], async () => {
          const { data } = await $fetch<{ data: { id: string } }>(id
            ? `/api/admin/institutions/${institutionId}/campuses/${id}`
            : `/api/admin/institutions/${institutionId}/campuses`, {
            method: id
              ? "PUT"
              : "POST",
            body,
          });
          ids.set(`campuses|${entry.identity}`, data.id);
        });
      }

      // ── The calendar ──
      const terms = of("terms");
      const yearBody = ({ body }: SetupEntry): Dates & { name: string } => ({
        name: String(body.name),
        starts_on: String(body.starts_on),
        ends_on: String(body.ends_on),
      });
      const resized: { entry: SetupEntry; body: Dates & { name: string } }[] = [];
      for (const entry of of("years")) {
        const own = terms.filter(term => term.references.academic_year_id === entry.identity);
        if (!entry.id) {
          await attempt([entry, ...own], async () => {
            const { data } = await $fetch<{ data: AcademicYear }>("/api/academics/years", {
              method: "POST",
              body: {
                ...yearBody(entry),
                institution_id: institutionId,
                periods: own
                  .map(term => ({
                    kind: periodKind,
                    ...term.body,
                    starts_on: String(term.body.starts_on),
                    ends_on: String(term.body.ends_on),
                  }))
                  .sort((a, b) => a.starts_on.localeCompare(b.starts_on)),
              },
            });
            ids.set(`years|${entry.identity}`, data.id);
          });
          continue;
        }
        // Its terms may still lie outside the new dates: widen the year first, trim it after them.
        const before = records.years.find(year => year.id === entry.id)!;
        const body = yearBody(entry);
        const wide = {
          ...body,
          starts_on: [before.starts_on, body.starts_on].sort()[0]!,
          ends_on: [before.ends_on, body.ends_on].sort()[1]!,
        };
        const widened = await attempt([entry], () => $fetch(`/api/academics/years/${entry.id}`, { method: "PUT", body: wide }));
        if (widened && (wide.starts_on !== body.starts_on || wide.ends_on !== body.ends_on)) resized.push({ entry, body });
      }
      for (const entry of terms.filter(term => !outcomes.value.has(entryKey(term)))) {
        const yearId = idOf("years", entry.references.academic_year_id!);
        if (!yearId) {
          settle([entry], t("setup.issues.depends_row"));
          continue;
        }
        const { academic_year_id: _, ...body } = entry.body;
        await attempt([entry], () => $fetch(entry.id
          ? `/api/academics/years/${yearId}/periods/${entry.id}`
          : `/api/academics/years/${yearId}/periods`, {
          method: entry.id
            ? "PUT"
            : "POST",
          body,
        }));
      }
      for (const { entry, body } of resized) {
        await attempt([entry], () => $fetch(`/api/academics/years/${entry.id}`, { method: "PUT", body }));
      }
      const chosen = of("years").find(entry => entry.body.is_current && (!entry.id || entry.changes.includes("is_current")));
      const chosenId = chosen && idOf("years", chosen.identity);
      if (chosen && chosenId && !outcomes.value.get(entryKey(chosen))) {
        await attempt([chosen], () => $fetch(`/api/academics/years/${chosenId}/status`, {
          method: "POST",
          body: { status: "active" },
        }));
      }

      // ── The lists ──
      for (const key of setupKeys) {
        const path = lists[key];
        if (!path) continue;
        const ready: { entry: SetupEntry; body: Record<string, unknown> }[] = [];
        for (const entry of of(key)) {
          const body = complete(entry);
          if (body) ready.push({ entry, body });
          else settle([entry], t("setup.issues.depends_row"));
        }

        // Classes are added to one year at a time.
        const groups = Map.groupBy(ready.filter(({ entry }) => !entry.id), ({ body }) => body.academic_year_id);
        for (const group of groups.values()) {
          for (let start = 0; start < group.length; start += MAX_NEW_ITEMS) {
            const part = group.slice(start, start + MAX_NEW_ITEMS);
            await attempt(part.map(({ entry }) => entry), async () => {
              const { data } = await $fetch<Saved>(path, {
                method: "POST",
                body: {
                  institution_id: institutionId,
                  items: part.map(({ body }) => body),
                },
              });
              const byCode = new Map(data.map(item => [item.code, item.id]));
              for (const { entry, body } of part) {
                const id = byCode.get(String(body.code));
                if (id) ids.set(`${key}|${entry.identity}`, id);
              }
            });
          }
        }
        for (const { entry, body } of ready.filter(({ entry }) => entry.id)) {
          await attempt([entry], () => $fetch(`${path}/${entry.id}`, { method: "PUT", body }));
        }
      }

      // ── Invitations last: they reach people, and may have to wait ──
      const staff = of("staff");
      for (let start = 0; start < staff.length; start += MAX_NEW_ITEMS) {
        await invite(staff.slice(start, start + MAX_NEW_ITEMS), institutionId);
      }
      return institutionId;
    }
    finally {
      saving.value = false;
      waiting.value = false;
    }
  }

  /** One request for all of them; whoever is refused is kept with the reason. */
  async function invite(entries: SetupEntry[], institutionId: string) {
    for (let tries = 1; ; tries++) {
      try {
        const { data } = await $fetch<InvitePeopleResponse>("/api/people/invitations", {
          method: "POST",
          body: {
            items: entries.map(({ body }) => ({
              ...body,
              institution_ids: [
                ...new Set((body.institution_ids as string[]).map(id => id === LATER
                  ? institutionId
                  : id)),
              ],
            })),
          },
        });
        const reasons = new Map(data.refused.map(item => [
          item.index,
          t(`apiErrors.${item.code}`),
        ]));
        for (const [index, entry] of entries.entries()) settle([entry], reasons.get(index));
        return;
      }
      catch (error) {
        const limited = (error as { status?: number } | null)?.status === 429;
        if (!limited || tries === INVITE_TRIES) {
          settle(entries, describeError(error).description);
          return;
        }
        waiting.value = true;
        await new Promise(resolve => setTimeout(resolve, INVITE_PAUSE));
        waiting.value = false;
      }
    }
  }

  return {
    saving,
    waiting,
    done,
    total,
    outcomes,
    confirmBreaks,
    save,
  };
}
