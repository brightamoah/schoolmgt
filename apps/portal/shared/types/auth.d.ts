import type { MembershipRole, Permission } from "@athena/contracts";

declare module "#auth-utils" {
  interface User {
    id: string;
    email: string;
    name: string;
    role: MembershipRole;
    /** Effective permissions, refreshed with every session check. */
    permissions: Permission[];
    /** Runs the whole system and may create schools; refreshed with every session check. */
    platformAdmin?: boolean;
    /** The school requires two-step sign-in: until it is set up, only the security page opens. */
    twoFactorSetup?: boolean;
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
  }
}

export {};
