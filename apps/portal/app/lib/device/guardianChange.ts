import type { DeviceChange, GuardianDetails, Learner } from "@athena/contracts";
import type { SavedLearner } from "./learnerChange";
import type { ChangeKind } from "./queue";
import { GUARDIAN_DETAILS, guardianDetails } from "@athena/contracts";
import { chooseFields, mergeFields, pickFields } from "./fieldMerge";

export type GuardianField = (typeof GUARDIAN_DETAILS)[number];

/** Changed details of a guardian the server has, and of what they are to this learner. */
export interface GuardianChange {
  learner_id: string;
  guardian_id: string;
  institution_id: string;
  name: string;
  /** The details the edit started from. */
  base: GuardianDetails;
  fields: GuardianDetails;
  /** Decides how a local phone number is read. */
  country: string | null;
}

export interface GuardianConflict {
  theirs: GuardianDetails;
  merged: GuardianDetails;
  fields: GuardianField[];
}

export const guardianFields = (details: GuardianDetails): GuardianDetails => pickFields(GUARDIAN_DETAILS, details);
function merge(base: GuardianDetails, mine: GuardianDetails, theirs: GuardianDetails) {
  return mergeFields(GUARDIAN_DETAILS, base, mine, theirs);
}

export const guardianTarget = (learnerId: string, guardianId: string) => `${learnerId}:${guardianId}`;

function liveDetails(learner: Learner, guardianId: string) {
  const link = learner.guardians.find(item => item.guardian.id === guardianId);
  return link && guardianFields(guardianDetails(link));
}

export function resolveGuardian(change: GuardianChange, conflict: GuardianConflict, keepMine: Set<string>): GuardianChange {
  return {
    ...change,
    base: conflict.theirs,
    fields: chooseFields(conflict, keepMine),
  };
}

/** The learner with guardian details the server does not have yet. */
export function withGuardianChange<T extends Pick<Learner, "guardians">>(learner: T, { guardian_id, fields }: GuardianChange): T {
  const { relationship, is_primary, is_emergency_contact, is_fee_payer, can_pick_up, lives_with, ...person } = fields;
  return {
    ...learner,
    guardians: learner.guardians.map(link => (link.guardian.id === guardian_id
      ? {
          guardian: {
            ...link.guardian,
            ...person,
          },
          relationship,
          is_primary,
          is_emergency_contact,
          is_fee_payer,
          can_pick_up,
          lives_with,
        }
      : { ...link, is_primary: link.is_primary && !is_primary })),
  };
}

export function createGuardianKind({ save, load }: {
  save: (change: GuardianChange, body: Record<string, unknown>) => Promise<SavedLearner>;
  /** The learner as they are at the server now. */
  load: (learnerId: string) => Promise<Learner>;
}): ChangeKind<GuardianChange, SavedLearner, GuardianConflict> {
  return {
    send: (payload, change: DeviceChange) => {
      const { relationship, is_primary, is_emergency_contact, is_fee_payer, can_pick_up, lives_with, ...person } = payload.fields;
      return save(payload, {
        relationship,
        is_primary,
        is_emergency_contact,
        is_fee_payer,
        can_pick_up,
        lives_with,
        guardian: { ...person, phone_country: payload.country },
        base: payload.base,
        change,
      });
    },
    combine: (earlier, later) => ({ ...later, base: earlier.base }),
    reconcile: async (payload, code) => {
      if (code !== "GUARDIAN_CHANGED") return null;
      const theirs = liveDetails(await load(payload.learner_id), payload.guardian_id);
      if (!theirs) return null;
      const { merged, fields } = merge(payload.base, payload.fields, theirs);
      return fields.length > 0
        ? {
            conflict: { theirs, merged, fields },
          }
        : {
            payload: { ...payload, base: theirs, fields: merged },
          };
    },
    follow: (next, sent, { data }) => {
      const base = liveDetails(data, next.guardian_id) ?? sent.fields;
      return {
        payload: { ...next, base, fields: merge(sent.fields, next.fields, base).merged },
      };
    },
    rebase: (next, before, after) => ({
      ...next,
      base: after.base,
      fields: merge(before.fields, next.fields, after.fields).merged,
    }),
  };
}
