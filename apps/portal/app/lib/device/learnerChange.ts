import type { CreateLearnerInput, DeviceChange, Learner } from "@athena/contracts";
import type { ChangeKind } from "./queue";
import type { GuardianDraft } from "~/utils/guardianDraft";

/** What an edit made on this device can change. Health notes are never here: a device does not have them. */
export const LEARNER_FIELDS = [
  "first_name",
  "middle_name",
  "last_name",
  "preferred_name",
  "date_of_birth",
  "sex",
  "nationality",
  "national_id",
  "home_language",
  "religion",
  "admission_number",
  "admission_date",
  "residency",
  "house_id",
  "exam_index_number",
  "previous_school",
] as const satisfies (keyof Learner)[];
export type LearnerField = (typeof LEARNER_FIELDS)[number];
export type LearnerFields = Pick<Learner, LearnerField>;

export type SavedLearner = { data: Learner };

/** A learner admitted on this device. The ID is made here, so they can pay and be opened before the server has them. */
export interface AdmissionChange {
  /** As pages show them until the server answers. */
  learner: Learner;
  body: Omit<CreateLearnerInput, "change" | "id" | "medical_notes" | "special_needs">;
  /** The guardians as they were typed, to correct them. */
  guardians: GuardianDraft[];
}

/** Changed details of a learner the server has. */
export interface LearnerChange {
  learner_id: string;
  institution_id: string;
  name: string;
  /** The version and details the edit started from. */
  version: number;
  base: LearnerFields;
  fields: LearnerFields;
}

/** The same details changed twice, differently: a person chooses. */
export interface LearnerConflict {
  version: number;
  theirs: LearnerFields;
  /** Everything put together, with this person's value where both changed one. */
  merged: LearnerFields;
  fields: LearnerField[];
}

/** Payments and later edits wait for the change with this record. */
export const admissionRecord = (learnerId: string) => `admission:${learnerId}`;

function clean<T>(value: T): T | null {
  return typeof value === "string"
    ? (value.trim() as T) || null
    : value ?? null;
}

export function learnerFields(learner: LearnerFields): LearnerFields {
  return Object.fromEntries(LEARNER_FIELDS.map(field => [
    field,
    clean(learner[field]),
  ])) as LearnerFields;
}

/** For each detail: the changed one wins over the untouched one. */
export function mergeLearner(base: LearnerFields, mine: LearnerFields, theirs: LearnerFields) {
  const fields: LearnerField[] = [];
  const merged = Object.fromEntries(LEARNER_FIELDS.map((field) => {
    const [before, here, there] = [
      clean(base[field]),
      clean(mine[field]),
      clean(theirs[field]),
    ];
    if (here !== before && there !== before && here !== there) fields.push(field);
    return [
      field,
      here === before
        ? there
        : here,
    ];
  })) as LearnerFields;
  return { merged, fields };
}

/** The change to send after somebody chose, for each detail both changed, whose value is right. */
export function resolveLearner(change: LearnerChange, conflict: LearnerConflict, keepMine: Set<string>): LearnerChange {
  return {
    ...change,
    version: conflict.version,
    base: conflict.theirs,
    fields: {
      ...conflict.merged,
      ...Object.fromEntries(conflict.fields
        .filter(field => !keepMine.has(field))
        .map(field => [field, conflict.theirs[field]])),
    },
  };
}

/** The learner with details the server does not have yet. */
export function withLearnerChange<T extends object>(learner: T, change: LearnerChange): T {
  return {
    ...learner,
    ...change.fields,
  };
}

/** What somebody changes after `before` was already on its way: what they left alone follows `after`. */
function moveOn(next: LearnerFields, before: LearnerFields, after: LearnerFields): LearnerFields {
  return mergeLearner(before, next, after).merged;
}

export function createAdmissionKind(
  save: (body: Record<string, unknown>) => Promise<SavedLearner>,
): ChangeKind<AdmissionChange, SavedLearner, never> {
  return {
    send: ({ learner, body }, change: DeviceChange) => save({ ...body, id: learner.id, change }),
    combine: (_earlier, later) => later,
    reconcile: async () => null,
    follow: payload => ({ payload }),
  };
}

export function createLearnerKind({ save, load }: {
  save: (learnerId: string, body: Record<string, unknown>) => Promise<SavedLearner>;
  /** The learner as they are at the server now. */
  load: (learnerId: string) => Promise<Learner>;
}): ChangeKind<LearnerChange, SavedLearner, LearnerConflict> {
  return {
    send: ({ learner_id, fields, version }, change: DeviceChange) => save(learner_id, { ...fields, version, change }),
    // The later one was made on top of the earlier one, but it is still compared with what the server had.
    combine: (earlier, later) => ({ ...later, version: earlier.version, base: earlier.base }),
    reconcile: async (payload, code) => {
      if (code !== "LEARNER_CHANGED") return null;
      const live = await load(payload.learner_id);
      const theirs = learnerFields(live);
      const { merged, fields } = mergeLearner(payload.base, payload.fields, theirs);
      return fields.length > 0
        ? {
            conflict: {
              version: live.version,
              theirs,
              merged,
              fields,
            },
          }
        : {
            payload: {
              ...payload,
              version: live.version,
              base: theirs,
              fields: merged,
            },
          };
    },
    follow: (next, sent, { data }) => {
      const base = learnerFields(data);
      return {
        payload: {
          ...next,
          version: data.version,
          base,
          fields: moveOn(next.fields, sent.fields, base),
        },
      };
    },
    rebase: (next, before, after) => ({
      ...next,
      version: after.version,
      base: after.base,
      fields: moveOn(next.fields, before.fields, after.fields),
    }),
    needs: ({ learner_id }) => admissionRecord(learner_id),
  };
}
