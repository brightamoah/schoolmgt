import type { InvitationStatus, PlatformSchool, PlatformSchoolDetails } from "@athena/contracts";
import type { DatabaseTransaction } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { setUserContext } from "@athena/database";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import { findLatestAdminInvitation } from "../queries/identity/invitations";
import { hasActiveTenantAdmin } from "../queries/identity/memberships";
import { isPlatformAdmin } from "../queries/identity/platformAdmins";
import { findTwoFactor } from "../queries/identity/twoFactor";
import { requireSessionUser } from "./accountSession";
import { INVITATION_EXPIRES_IN } from "./authTokens";
import { buildAuthLink, sendTenantMail } from "./notify";
import { invitationStatus } from "./people";

/**
 * Resolves the signed-in person and requires them to run the whole system, with two-step sign-in on:
 * a stolen password alone must never reach every school. Run inside `withTenant` of the school they
 * are signed in to.
 */
export async function requirePlatformAdmin(tx: DatabaseTransaction, sessionId: string, tenantId: string) {
  const { user } = await requireSessionUser(tx, sessionId, tenantId);
  if (!await isPlatformAdmin(tx, user.id)) {
    throw new HTTPError({
      status: 403,
      statusText: "FORBIDDEN",
      message: "You do not have permission to do this.",
    });
  }

  await setUserContext(tx, user.id);
  if (!(await findTwoFactor(tx, user.id))?.confirmedAt) {
    throw new HTTPError({
      status: 403,
      statusText: "PLATFORM_TWO_FACTOR_REQUIRED",
      message: "Turn on two-step sign-in before you manage schools.",
    });
  }
  return user;
}

export function schoolNotFound() {
  return new HTTPError({
    status: 404,
    statusText: "SCHOOL_NOT_FOUND",
    message: "That school could not be found.",
  });
}

/** What follows a school's short name in its address (`NITRO_SCHOOL_HOST_SUFFIX`). */
export function requireSchoolHostSuffix(): string {
  const configured = String(useRuntimeConfig()["schoolHostSuffix"] ?? "").trim().toLowerCase();
  const suffix = configured || (import.meta.dev
    ? ".localhost"
    : "");
  // It must start with a separator, or a short name could spell another address.
  if (!/^[.-][a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(suffix)) {
    throw new HTTPError({
      status: 503,
      statusText: "SCHOOL_ADDRESS_NOT_SET",
      message: "NITRO_SCHOOL_HOST_SUFFIX is missing or not valid.",
    });
  }
  return suffix;
}

/** The new school's own origin. Only the port is taken from the caller, and only in development. */
export function schoolOrigin(host: string, appUrl: string): string {
  if (!import.meta.dev) return `https://${host}`;
  const { port } = new URL(appUrl);
  return `http://${host}${port
    ? `:${port}`
    : ""}`;
}

type SchoolRow = {
  id: string;
  name: string;
  slug: string;
  status: PlatformSchool["status"];
  createdAt: Date;
  domains: { host: string }[];
};

export function toPlatformSchool(row: SchoolRow): PlatformSchool {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    host: row.domains[0]?.host ?? null,
    status: row.status,
    created_at: row.createdAt.toISOString(),
  };
}

/** Adds who runs the school. Run inside `withTenant` of that school. */
export async function toSchoolDetails(tx: DatabaseTransaction, row: SchoolRow): Promise<PlatformSchoolDetails> {
  const invitation = await findLatestAdminInvitation(tx, row.id);
  const status: InvitationStatus | null = invitation && invitationStatus(invitation);
  return {
    ...toPlatformSchool(row),
    has_admin: await hasActiveTenantAdmin(tx, row.id),
    invitation: invitation && status
      ? {
          name: invitation.name,
          email: invitation.email,
          status,
          last_sent_at: invitation.lastSentAt.toISOString(),
          expires_at: invitation.expiresAt.toISOString(),
        }
      : null,
  };
}

type SchoolInvitation = {
  school: { id: string; name: string };
  origin: string;
  token: string;
  name: string;
  email: string;
  inviterName: string;
};

/** Emails the first administrator their link; false when the mail server refused it. */
export async function sendSchoolInvitation(event: H3Event, input: SchoolInvitation): Promise<boolean> {
  try {
    await sendTenantMail(event, {
      tenantId: input.school.id,
      to: input.email,
      template: "invitation",
      data: {
        tenant_name: input.school.name,
        name: input.name,
        inviter_name: input.inviterName,
        action_url: buildAuthLink(input.origin, "/auth/accept-invite", input.token),
        expires_in: INVITATION_EXPIRES_IN,
      },
    });
    return true;
  }
  catch (error) {
    console.error("[identity] school invitation was not delivered", {
      tenantId: input.school.id,
      error: error instanceof Error
        ? error.message
        : String(error),
    });
    return false;
  }
}
