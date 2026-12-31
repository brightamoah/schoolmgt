import type { GuardianLinkInput, GuardianRelationship, LearnerGuardian } from "@athena/contracts";

/** A guardian being typed in a form: either a new person or a link to one found by phone. */
export interface GuardianDraft {
  key: string;
  /** Set when linking an existing guardian (a sibling's parent). */
  guardianId: string | null;
  linkedName: string | null;
  title: string;
  firstName: string;
  lastName: string;
  phone: string;
  altPhone: string;
  email: string;
  occupation: string;
  address: string;
  preferredLanguage: string;
  relationship: GuardianRelationship;
  isPrimary: boolean;
  isEmergencyContact: boolean;
  isFeePayer: boolean;
  canPickUp: boolean;
  livesWith: boolean;
}

let draftCounter = 0;

export function newGuardianDraft(isPrimary = false): GuardianDraft {
  draftCounter += 1;
  return {
    key: `guardian-${draftCounter}`,
    guardianId: null,
    linkedName: null,
    title: "",
    firstName: "",
    lastName: "",
    phone: "",
    altPhone: "",
    email: "",
    occupation: "",
    address: "",
    preferredLanguage: "",
    relationship: "mother",
    isPrimary,
    isEmergencyContact: isPrimary,
    isFeePayer: isPrimary,
    canPickUp: true,
    livesWith: isPrimary,
  };
}

export function draftFromLink(link: LearnerGuardian): GuardianDraft {
  draftCounter += 1;
  const { guardian } = link;
  return {
    key: `guardian-${draftCounter}`,
    guardianId: guardian.id,
    linkedName: null,
    title: guardian.title ?? "",
    firstName: guardian.first_name,
    lastName: guardian.last_name,
    phone: guardian.phone,
    altPhone: guardian.alt_phone ?? "",
    email: guardian.email ?? "",
    occupation: guardian.occupation ?? "",
    address: guardian.address ?? "",
    preferredLanguage: guardian.preferred_language ?? "",
    relationship: link.relationship,
    isPrimary: link.is_primary,
    isEmergencyContact: link.is_emergency_contact,
    isFeePayer: link.is_fee_payer,
    canPickUp: link.can_pick_up,
    livesWith: link.lives_with,
  };
}

export function draftFlags(draft: GuardianDraft) {
  return {
    relationship: draft.relationship,
    is_primary: draft.isPrimary,
    is_emergency_contact: draft.isEmergencyContact,
    is_fee_payer: draft.isFeePayer,
    can_pick_up: draft.canPickUp,
    lives_with: draft.livesWith,
  };
}

/** The guardian's own details; `country` (the school's) decides how local phone numbers are read. */
export function draftPerson(draft: GuardianDraft, country: string | null) {
  return {
    title: draft.title,
    first_name: draft.firstName,
    last_name: draft.lastName,
    phone: draft.phone,
    alt_phone: draft.altPhone,
    email: draft.email,
    occupation: draft.occupation,
    address: draft.address,
    preferred_language: draft.preferredLanguage,
    phone_country: country,
  };
}

/** Request body for linking: an existing guardian by id, or a new one. */
export function draftToLink(draft: GuardianDraft, country: string | null): GuardianLinkInput {
  return draft.guardianId
    ? {
        guardian_id: draft.guardianId,
        ...draftFlags(draft),
      }
    : {
        guardian: draftPerson(draft, country),
        ...draftFlags(draft),
      };
}

/** A typed guardian as a learner's page shows them, before the server has them. */
export function draftAsLink(draft: GuardianDraft): LearnerGuardian {
  return {
    guardian: {
      // Only tells entries apart until the server gives an ID.
      id: draft.guardianId ?? draft.key,
      title: draft.title || null,
      first_name: draft.firstName,
      last_name: draft.lastName,
      phone: draft.phone,
      alt_phone: draft.altPhone || null,
      email: draft.email || null,
      occupation: draft.occupation || null,
      address: draft.address || null,
      preferred_language: draft.preferredLanguage || null,
      has_portal_access: false,
    },
    ...draftFlags(draft),
  };
}
