import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

export const relations = defineRelations(schema, r => ({
  tenants: {
    domains: r.many.tenantDomains({
      from: r.tenants.id,
      to: r.tenantDomains.tenantId,
    }),
    memberships: r.many.memberships({
      from: r.tenants.id,
      to: r.memberships.tenantId,
    }),
    sessions: r.many.sessions({
      from: r.tenants.id,
      to: r.sessions.tenantId,
    }),
    authTokens: r.many.authTokens({
      from: r.tenants.id,
      to: r.authTokens.tenantId,
    }),
    mailSettings: r.one.mailSettings({
      from: r.tenants.id,
      to: r.mailSettings.tenantId,
    }),
  },
  tenantDomains: {
    tenant: r.one.tenants({
      from: r.tenantDomains.tenantId,
      to: r.tenants.id,
    }),
  },
  users: {
    memberships: r.many.memberships({
      from: r.users.id,
      to: r.memberships.userId,
    }),
    sessions: r.many.sessions({
      from: r.users.id,
      to: r.sessions.userId,
    }),
    authTokens: r.many.authTokens({
      from: r.users.id,
      to: r.authTokens.userId,
    }),
  },
  memberships: {
    tenant: r.one.tenants({
      from: r.memberships.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.memberships.userId,
      to: r.users.id,
    }),
  },
  sessions: {
    tenant: r.one.tenants({
      from: r.sessions.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.sessions.userId,
      to: r.users.id,
    }),
  },
  authTokens: {
    tenant: r.one.tenants({
      from: r.authTokens.tenantId,
      to: r.tenants.id,
    }),
    user: r.one.users({
      from: r.authTokens.userId,
      to: r.users.id,
    }),
  },
  mailSettings: {
    tenant: r.one.tenants({
      from: r.mailSettings.tenantId,
      to: r.tenants.id,
    }),
  },
}));
