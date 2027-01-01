import type { CreateSchoolRequest, InvitationStatus, ModuleKey, PlatformSchool, PlatformSchoolChangedResponse, PlatformSchoolDetails } from "@athena/contracts";
import type { Database, DatabaseTransaction, Operator } from "@athena/database";
import type { H3Event } from "nitro/h3";
import { activeModules, schoolHost } from "@athena/contracts";
import { setConsoleContext, withTenant } from "@athena/database";
import { uuidv7 } from "@athena/domain-kit";
import { HTTPError } from "nitro";
import { useRuntimeConfig } from "nitro/runtime-config";
import { createInvitation, findLatestAdminInvitation } from "../queries/identity/invitations";
import { hasActiveTenantAdmin } from "../queries/identity/memberships";
import { addSchoolAddress, createSchool, findSchool } from "../queries/tenant/schools";
import { recordAudit } from "./audit";
import { createInvitationToken, INVITATION_EXPIRES_IN, INVITATION_TTL_MS } from "./authTokens";
import { buildAuthLink, sendTenantMail } from "./notify";
import { invitationStatus } from "./people";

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
  blockedModules: ModuleKey[];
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
    allowed_modules: activeModules([], row.blockedModules),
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

type Provision = {
  school: CreateSchoolRequest & { app_url: string };
  operator: Pick<Operator, "id" | "name">;
};

/**
 * Creates a school, its address and the invitation for its first administrator, then emails it.
 * `alsoSave` runs in the same transaction, so what it records stands or falls with the school.
 */
export async function provisionSchool(
  event: H3Event,
  db: Database,
  { school, operator }: Provision,
  alsoSave: (tx: DatabaseTransaction, schoolId: string) => Promise<void>,
): Promise<PlatformSchoolChangedResponse> {
  const host = schoolHost(school.slug, requireSchoolHostSuffix());
  const schoolId = uuidv7();
  const { token, tokenHash } = await createInvitationToken();

  // Under the new school's own context: its invitation and audit event belong to it.
  const details = await withTenant(db, schoolId, async (tx) => {
    const isNew = await createSchool(tx, {
      id: schoolId,
      name: school.name,
      slug: school.slug,
      timezone: school.timezone,
      defaultLocale: school.default_locale,
    });
    if (!isNew) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_SLUG_TAKEN",
        message: "Another school already uses this short name.",
        data: {
          params: { slug: school.slug },
        },
      });
    }
    if (!await addSchoolAddress(tx, schoolId, host)) {
      throw new HTTPError({
        status: 409,
        statusText: "SCHOOL_ADDRESS_TAKEN",
        message: "Another school already uses this address.",
        data: {
          params: { host },
        },
      });
    }

    await createInvitation(tx, {
      tenantId: schoolId,
      email: school.admin_email,
      name: school.admin_name,
      role: "tenant_admin",
      invitedByUserId: null,
      tokenHash,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
    });
    await recordAudit(event, tx, {
      tenantId: schoolId,
      action: "platform_schools_post",
      actor: operator,
      subjectId: schoolId,
      subjectLabel: school.name,
    });

    await setConsoleContext(tx);
    await alsoSave(tx, schoolId);

    const created = await findSchool(tx, schoolId);
    if (!created) throw new Error("School insert returned no row.");
    return toSchoolDetails(tx, created);
  });

  // After the commit: the notification service has to find the school.
  const sent = await sendSchoolInvitation(event, {
    school: details,
    origin: schoolOrigin(host, school.app_url),
    token,
    name: school.admin_name,
    email: school.admin_email,
    inviterName: operator.name,
  });
  return { data: details, invitation_sent: sent };
}
