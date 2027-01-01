import type { MembershipRole, Operator, Permission } from "@athena/contracts";

declare module "#auth-utils" {
  interface User {
    id: string;
    email: string;
    name: string;
    role: MembershipRole;
    /** Effective permissions, refreshed with every session check. */
    permissions: Permission[];
    /** The school requires two-step sign-in: until it is set up, only the security page opens. */
    twoFactorSetup?: boolean;
    /** Belongs to some of the schools only, so what all schools share is not theirs to change. */
    someSchools?: boolean;
    /** May do different things in different schools: `GET /api/institutions` says what (`my_permissions`). */
    rolesPerSchool?: boolean;
    tenantId: string;
    tenantSlug: string;
  }

  interface UserSession {
    user: User;
    sessionId: string;
    loggedInAt: string;
    expiresAt: string;
    /** The id only; read everything else from `resolveTenant` (server) or `useTenant` (app). */
    tenant: { id: string };
    /** Only on the owner console's address, where there is never a `user`. */
    operator?: Operator;
  }

  /** Stays in the sealed cookie: `/api/_auth/session` never sends it to the browser's scripts. */
  interface SecureSessionData {
    consoleSessionId?: string;
  }
}

export {};
