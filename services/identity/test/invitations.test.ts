import type { Invitee } from "../src/utils/invitations";
import { describe, expect, it } from "vitest";
import { decideInvitation, invitationMail, resendRefusal } from "../src/utils/invitations";

const now = new Date("2026-12-28T10:00:00Z");
const longAgo = new Date("2026-12-20T10:00:00Z");
const staff: Invitee = {
  email: "ama@akoma.localhost",
  name: "Ama Mensah",
  role: "teacher",
  institutionIds: ["s1"],
};
const guardian: Invitee = {
  ...staff,
  role: "guardian",
  subject: { type: "guardian", id: "g1" },
};
const known = (membership: "active" | "disabled" | null, verified = true) => ({ id: "u1", verified, membership });
const nobody = { user: null, open: null };

describe("who is invited", () => {
  it("invites somebody new, also with an account at another school", () => {
    expect(decideInvitation(staff, nobody, now)).toEqual({ kind: "invite", replaces: false });
    expect(decideInvitation(staff, {
      user: known(null),
      open: null,
    }, now)).toEqual({ kind: "invite", replaces: false });
  });

  it("refuses staff who are members or were invited", () => {
    expect(decideInvitation(staff, {
      user: known("active"),
      open: null,
    }, now)).toEqual({ kind: "refused", code: "ALREADY_MEMBER" });
    const open = { subjectType: null, subjectId: null, lastSentAt: longAgo };
    expect(decideInvitation(staff, { user: null, open }, now)).toEqual({ kind: "refused", code: "INVITATION_EXISTS" });
  });

  it("links a guardian only to an account whose address was confirmed", () => {
    expect(decideInvitation(guardian, {
      user: known("active"),
      open: null,
    }, now)).toEqual({ kind: "linked", userId: "u1" });
    expect(decideInvitation(guardian, {
      user: known("active", false),
      open: null,
    }, now)).toEqual({ kind: "invite", replaces: false });
    expect(decideInvitation(guardian, {
      user: known("disabled"),
      open: null,
    }, now)).toEqual({ kind: "refused", code: "ACCOUNT_DISABLED" });
  });

  it("replaces a guardian's own invitation after a minute, never somebody else's", () => {
    const own = { subjectType: "guardian" as const, subjectId: "g1", lastSentAt: longAgo };
    expect(decideInvitation(guardian, { user: null, open: own }, now)).toEqual({ kind: "invite", replaces: true });
    expect(decideInvitation(guardian, {
      user: null,
      open: { ...own, lastSentAt: now },
    }, now)).toEqual({ kind: "refused", code: "RESEND_TOO_SOON" });
    expect(decideInvitation(guardian, {
      user: null,
      open: { ...own, subjectId: "g2" },
    }, now)).toEqual({ kind: "refused", code: "INVITATION_EXISTS" });
  });
});

describe("sending an invitation again", () => {
  const open = {
    acceptedAt: null,
    revokedAt: null,
    expiresAt: new Date("2027-01-02T10:00:00Z"),
    lastSentAt: longAgo,
    institutionIds: ["s1"],
  };
  const actor = {
    schools: ["s1"],
    mayAssign: true,
    now,
  };

  it("allows open and expired ones", () => {
    expect(resendRefusal(open, actor)).toBeNull();
    expect(resendRefusal({ ...open, expiresAt: longAgo }, actor)).toBeNull();
    expect(resendRefusal(open, { ...actor, schools: null })).toBeNull();
  });

  it("refuses closed ones, other schools, higher roles and one just sent", () => {
    expect(resendRefusal({ ...open, acceptedAt: longAgo }, actor)).toBe("INVITATION_CLOSED");
    expect(resendRefusal({ ...open, revokedAt: longAgo }, actor)).toBe("INVITATION_CLOSED");
    expect(resendRefusal(open, {
      ...actor,
      schools: ["s2"],
    })).toBe("SCHOOL_NOT_ALLOWED");
    expect(resendRefusal(open, { ...actor, mayAssign: false })).toBe("ROLE_NOT_ALLOWED");
    expect(resendRefusal({ ...open, lastSentAt: now }, actor)).toBe("RESEND_TOO_SOON");
  });
});

it("invites to the chosen schools, not to the organisation", () => {
  const { data } = invitationMail({
    invitation: {
      email: staff.email,
      name: staff.name,
      institutionIds: ["s1", "s2"],
    },
    token: "t".repeat(32),
  }, {
    tenantName: "Adom Schools",
    schools: [
      { id: "s1", name: "Adom Primary" },
      { id: "s2", name: "Adom Nursery" },
      { id: "s3", name: "Adom Senior High" },
    ],
    inviterName: null,
    origin: "http://adom.localhost:3000",
  });
  expect(data?.["tenant_name"]).toBe("Adom Primary and Adom Nursery");
});
