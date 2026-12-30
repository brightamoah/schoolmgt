# 0005 — Managed identity + Cedar/ReBAC

> **Status:** Partially superseded by [ADR-0012](0012-self-hosted-auth-nuxt-auth-utils.md) (Customer
> identity and Sessions sections) · **Date:** 2026-11-10
> The Authorization decision (Cedar/ReBAC) remains in force. The Service-to-service section is amended by
> [ADR-0013](0013-internal-service-authentication.md): signed service tokens are the phase 2 target;
> phase 1 uses a shared internal token with binding-only reachability.
> **Owner:** Security & Architecture

## Context

Athena serves parents, minors, staff, administrators, auditors and partners. RBAC alone cannot answer
"which learners may this teacher see?" or "is this adult the guardian of this child?". Building
credential storage, MFA, federation and breach response is high-risk and undifferentiated.

Cloudflare Access is designed for workforce zero-trust, not millions of customer identities. Running
Keycloak/OpenFGA as separate clusters conflicts with the Cloudflare-native, low-ops goal.

## Decision

- **Customer identity:** managed OIDC IdP (Clerk/Auth0/Entra External ID) with SAML federation, SCIM,
  passkeys/TOTP; abstracted behind `identity-service`.
- **Workforce/platform:** Cloudflare Access + MFA, separate from customer identity.
- **Sessions:** opaque `HttpOnly` cookie at the BFF; Postgres authority; DO revocation; KV cache.
- **Authorization:** `authorization-service` combines RBAC + ABAC + ReBAC, evaluated by **Cedar
  (WASM)** with relationship tuples in Postgres; decisions cached briefly with versioned keys.
- **Service-to-service:** short-lived signed service JWT; every service re-authorizes.
- No tokens in browser storage; no shared static service secrets.

## Consequences

**Positive:** avoids building auth; enterprise SSO/SCIM; phishing-resistant MFA; expressive,
auditable policies; relationship-aware access; no extra policy cluster.

**Negative:** IdP vendor dependency and cost; Cedar/ReBAC policy authoring and testing; cache
invalidation complexity; IdP outage affects new logins.

**Mitigations:** abstraction in `identity-service`, break-glass tenant admin, SLA review, policy test
vectors, invalidation events, session authority in Postgres, pen test.

## Alternatives considered

| Option                          | Why rejected                                                          |
| ------------------------------- | --------------------------------------------------------------------- |
| Build auth in-house             | High security risk and cost; not differentiated.                      |
| Keycloak self-hosted            | Another cluster to operate; conflicts with low-ops goal.              |
| Cloudflare Access for customers | Workforce-oriented; not a CIAM for millions of parents/learners.      |
| RBAC only                       | Cannot express guardian/teacher relationships safely.                 |
| OpenFGA/SpiceDB hosted          | Another service/DB to operate; Cedar + Postgres covers current graph. |

## References

- [Identity & access](../architecture/security/identity-and-access.md)
- [Security architecture](../architecture/security/security-architecture.md)
- [ADR-0003](0003-postgres-hyperdrive-and-rls.md)
