import type { MembershipRole } from "@athena/contracts";

declare module "#auth-utils" {
  interface User {
    id: string;
    email: string;
    name: string;
    role: MembershipRole;
    tenantId: string;
    tenantSlug: string;
  }

  interface UserSession {
    user: User;
    sessionId: string;
    loggedInAt: string;
    expiresAt: string;
    tenant: {
      id: string;
      slug: string;
      name: string;
      host: string;
      self_signup_enabled: boolean;
    };
  }
}

export {};
