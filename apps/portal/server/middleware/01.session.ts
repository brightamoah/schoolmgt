/**
 * Re-validates the sealed session cookie on every page and API request:
 * - the cookie must belong to this tenant (cookies are host-scoped, but a copied cookie is not);
 * - the identity session must be unexpired and unrevoked, and the user and membership active;
 * - the role is refreshed from identity so demotions take effect within the check cache window.
 */
export default defineEventHandler(async (event) => {
  if (isPublicAssetPath(event.path)) return;

  const session = await getUserSession(event);
  if (!session.user) return;

  const tenant = await resolveTenant(event);
  const expired = !session.expiresAt || Date.parse(session.expiresAt) <= Date.now();

  if (!session.sessionId || session.user.tenantId !== tenant.id || expired) {
    await clearUserSession(event);
    return;
  }

  const check = await checkIdentitySession(event, session.sessionId, tenant.id);

  if (!check || check.user_id !== session.user.id) {
    await clearUserSession(event);
    return;
  }

  if (check.role !== session.user.role) {
    await replaceUserSession(event, {
      ...session,
      user: { ...session.user, role: check.role },
    });
  }
});
