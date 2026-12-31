import type { AssignableRole, FamilySubjectType, InvitationRefusal, QueueMailRequest } from "@athena/contracts";
import type { DatabaseTransaction, Invitation } from "@athena/database";
import type { SchoolScope } from "./schools";
import { acrossSchools } from "@athena/database";
import { createInvitations, listOpenInvitationsByEmail, revokeInvitations } from "../queries/identity/invitations";
import { listSchoolNames } from "../queries/identity/schools";
import { listUsersByEmail } from "../queries/identity/users";
import { createInvitationToken, INVITATION_EXPIRES_IN, INVITATION_TTL_MS } from "./authTokens";
import { buildAuthLink } from "./notify";
import { invitationStatus } from "./people";
import { coversSchools, joinedNames } from "./schools";

export const RESEND_COOLDOWN_MS = 60 * 1000;

export type Invitee = {
  email: string;
  name: string;
  role: AssignableRole;
  /** Schools the person gets on accepting; none for a tenant administrator, who has all. */
  institutionIds: string[];
  subject?: { type: FamilySubjectType; id: string };
};
export type InviteOutcome
  = | { kind: "invited"; invitation: Invitation; token: string }
    /** Has an account here already, which only needs to be linked to the record. */
    | { kind: "linked"; userId: string }
    | { kind: "refused"; code: InvitationRefusal };

/** Why an invitation cannot be sent again, or null when it can. */
export function resendRefusal(
  invitation: Pick<Invitation, "acceptedAt" | "revokedAt" | "expiresAt" | "lastSentAt" | "institutionIds">,
  { schools, mayAssign, now }: { schools: SchoolScope; mayAssign: boolean; now: Date },
): InvitationRefusal | null {
  if (!coversSchools(schools, invitation.institutionIds)) return "SCHOOL_NOT_ALLOWED";
  const status = invitationStatus(invitation, now);
  if (status !== "pending" && status !== "expired") return "INVITATION_CLOSED";
  // Sending again extends a grant, so the same role rule as inviting applies.
  if (!mayAssign) return "ROLE_NOT_ALLOWED";
  return now.getTime() - invitation.lastSentAt.getTime() < RESEND_COOLDOWN_MS
    ? "RESEND_TOO_SOON"
    : null;
}

type Known = {
  user: { id: string; verified: boolean; membership: "invited" | "active" | "disabled" | null; elsewhere?: boolean } | null;
  open: { subjectType: FamilySubjectType | null; subjectId: string | null; lastSentAt: Date } | null;
};

/** What happens to one person, given what is known about their address. */
export function decideInvitation(invitee: Invitee, { user, open }: Known, now: Date):
  { kind: "invite"; replaces: boolean } | Exclude<InviteOutcome, { kind: "invited" }> {
  if (invitee.subject) {
    if (user?.membership === "disabled") return { kind: "refused", code: "ACCOUNT_DISABLED" };
    // Only an address its owner has confirmed may be linked without an invitation.
    if (user?.verified && user.membership === "active") return { kind: "linked", userId: user.id };
    if (!open) return { kind: "invite", replaces: false };
    if (open.subjectType !== invitee.subject.type || open.subjectId !== invitee.subject.id) {
      return { kind: "refused", code: "INVITATION_EXISTS" };
    }
    return now.getTime() - open.lastSentAt.getTime() < RESEND_COOLDOWN_MS
      ? { kind: "refused", code: "RESEND_TOO_SOON" }
      : { kind: "invite", replaces: true };
  }
  if (user?.membership && user.membership !== "invited") {
    return {
      kind: "refused",
      code: user.elsewhere
        ? "MEMBER_ELSEWHERE"
        : "ALREADY_MEMBER",
    };
  }
  return open
    ? { kind: "refused", code: "INVITATION_EXISTS" }
    : { kind: "invite", replaces: false };
}

/**
 * Invites many people with a handful of queries and says what happened to each, in the same order. The
 * same address twice is invited once.
 */
export async function inviteMany(
  tx: DatabaseTransaction,
  { tenantId, invitedByUserId, schools }: { tenantId: string; invitedByUserId: string; schools: SchoolScope },
  invitees: Invitee[],
): Promise<InviteOutcome[]> {
  const now = new Date();
  const emails = [
    ...new Set(invitees.map(invitee => invitee.email)),
  ];
  // An address is used once in the whole organisation, so other schools count too.
  const [foundUsers, foundOpen] = await acrossSchools(tx, async () => [
    await listUsersByEmail(tx, tenantId, emails),
    await listOpenInvitationsByEmail(tx, tenantId, emails),
  ] as const);
  const users = new Map(foundUsers.map(user => [user.email, user]));
  const open = new Map(foundOpen.map(item => [item.email, item]));

  const seen = new Set<string>();
  const decisions = invitees.map((invitee) => {
    const user = users.get(invitee.email);
    const decision = decideInvitation(invitee, {
      user: user
        ? {
            id: user.id,
            verified: user.emailVerifiedAt !== null,
            membership: user.memberships[0]?.status ?? null,
            // The inviter cannot see this person in the list, so the refusal says why.
            elsewhere: schools !== null
              && user.memberships[0]?.role !== "tenant_admin"
              && (user.memberships[0]?.institutionIds.length ?? 0) > 0
              && !user.memberships[0]!.institutionIds.some(id => schools.includes(id)),
          }
        : null,
      open: open.get(invitee.email) ?? null,
    }, now);
    if (decision.kind !== "invite") return decision;
    if (seen.has(invitee.email)) return { kind: "refused", code: "INVITATION_EXISTS" } as const;
    seen.add(invitee.email);
    return decision;
  });

  await revokeInvitations(tx, tenantId, decisions.flatMap((decision, index) =>
    decision.kind === "invite" && decision.replaces
      ? [open.get(invitees[index]!.email)!.id]
      : []));
  const tokens = await Promise.all(decisions.map(decision => decision.kind === "invite"
    ? createInvitationToken()
    : null));
  const saved = await createInvitations(tx, tokens.flatMap((token, index) => {
    if (!token) return [];
    const { email, name, role, institutionIds, subject } = invitees[index]!;
    return [
      {
        tenantId,
        email,
        name,
        role,
        institutionIds,
        invitedByUserId,
        tokenHash: token.tokenHash,
        expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
        ...(subject
          ? { subjectType: subject.type, subjectId: subject.id }
          : {}),
      },
    ];
  }));
  const byHash = new Map(saved.map(row => [row.tokenHash, row]));

  return decisions.map((decision, index): InviteOutcome => {
    if (decision.kind !== "invite") return decision;
    const { token, tokenHash } = tokens[index]!;
    const invitation = byHash.get(tokenHash);
    // Somebody else invited this address at the same moment.
    return invitation
      ? { kind: "invited", invitation, token }
      : { kind: "refused", code: "INVITATION_EXISTS" };
  });
}

/** Also the schools the inviter cannot see: "every school" would otherwise mean only theirs. */
export function invitationSchools(tx: DatabaseTransaction, tenantId: string): Promise<{ id: string; name: string }[]> {
  return acrossSchools(tx, () => listSchoolNames(tx, tenantId));
}

export function invitationMail(
  { invitation, token }: { invitation: Pick<Invitation, "email" | "name" | "institutionIds">; token: string },
  { tenantName, schools, inviterName, origin }: {
    tenantName: string;
    /** Every school of the tenant, from `invitationSchools()`. */
    schools: { id: string; name: string }[];
    inviterName: string | null;
    origin: string;
  },
): QueueMailRequest["messages"][number] {
  return {
    to: invitation.email,
    template: "invitation",
    data: {
      tenant_name: new Intl.ListFormat("en").format(joinedNames(invitation.institutionIds, { schools, tenantName })),
      name: invitation.name,
      ...(inviterName
        ? { inviter_name: inviterName }
        : {}),
      action_url: buildAuthLink(origin, "/auth/accept-invite", token),
      expires_in: INVITATION_EXPIRES_IN,
    },
  };
}
