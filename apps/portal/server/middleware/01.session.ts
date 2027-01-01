import { createError, defineHandler, setCookie } from "nuxt/server";
import { belongsToEverySchool, isOutsideSchools } from "../utils/schoolScope";

/** What someone may still use while their school waits for them to set up two-step sign-in. */
const SETUP_PATHS = [
  "/api/account/",
  "/api/auth/",
  "/api/_auth/",
  "/api/tenant/",
  "/api/_nuxt_icon/",
  "/api/health",
];

/** What covers every school of the organisation (`requireEverySchool`). */
const SHARED_PERMISSIONS = new Set<string>(["settings.manage", "roles.manage", "audit.view"]);

/**
 * Re-validates the sealed session cookie on every page and API request:
 * - the cookie must belong to this tenant (cookies are host-scoped, but a copied cookie is not);
 * - the identity session must be unexpired and unrevoked, and the user and membership active;
 * - the role and permissions are refreshed from identity so changes take effect within the check cache window.
 */
export default defineHandler(async (event) => {
  if (isPublicAssetPath(event.url.pathname)) return;

  // The error page needs no session, and must not sign anyone out.
  if (event.context.addressError) return;

  const session = await getUserSession(event);
  if (event.context.console) return checkConsoleSession(event, session);

  // A console session is worth nothing anywhere else.
  if (session.operator) {
    await clearUserSession(event);
    return;
  }
  if (!session.user) return;

  // Nobody is signed in on the system's own address.
  if (event.context.systemAddress) {
    await clearUserSession(event);
    return;
  }

  const tenant = await resolveTenant(event);
  const expired = !session.expiresAt || Date.parse(session.expiresAt) <= Date.now();

  if (!session.sessionId || session.user.tenantId !== tenant.id || expired) {
    await clearUserSession(event);
    return;
  }

  const check = await checkIdentitySession(event, session.sessionId, tenant.id);

  if (!check || check.user_id !== session.user.id) {
    // `plugins/device.client.ts` reads it and removes what this person's device kept.
    if (event.context.accountBlocked) {
      setCookie(event, BLOCKED_COOKIE, session.user.id, {
        path: "/",
        sameSite: "lax",
        secure: true,
        maxAge: 7 * 86_400,
      });
    }
    await clearUserSession(event);
    return;
  }

  // Kept for the audit log: signing out clears the session before the event is written.
  event.context.auditActor = { id: session.user.id, name: session.user.name };
  setRequestSchools(event, check);

  if (!isOutsideSchools(event)) await limitToModuleSchools(event, tenant.id);

  const permissionsChanged = check.permissions.join() !== (session.user.permissions ?? []).join();
  const setupChanged = check.two_factor_setup_required !== Boolean(session.user.twoFactorSetup);
  // Only people with settings to change see the difference, so nobody else waits for it.
  const shared = check.permissions.filter(permission => SHARED_PERMISSIONS.has(permission));
  const heldInPart = Object.values(check.school_permissions ?? {}).some(held => shared.some(permission => !held.includes(permission)));
  const someSchools = shared.length > 0
    && (heldInPart || !await belongsToEverySchool(event, tenant.id, check.institution_ids));
  const rolesPerSchool = check.school_permissions !== null;
  const schoolsChanged = someSchools !== Boolean(session.user.someSchools)
    || rolesPerSchool !== Boolean(session.user.rolesPerSchool);
  if (check.role !== session.user.role || permissionsChanged || setupChanged || schoolsChanged) {
    await replaceUserSession(event, {
      ...session,
      user: {
        ...session.user,
        role: check.role,
        permissions: check.permissions,
        twoFactorSetup: check.two_factor_setup_required,
        someSchools,
        rolesPerSchool,
      },
    });
  }

  const { pathname } = event.url;
  if (check.two_factor_setup_required && pathname.startsWith("/api/") && !SETUP_PATHS.some(path => pathname.startsWith(path))) {
    throw createError({
      status: 403,
      statusText: "TWO_FACTOR_SETUP_REQUIRED",
      message: "Your school requires two-step sign-in. Set it up on the security page first.",
    });
  }
});
