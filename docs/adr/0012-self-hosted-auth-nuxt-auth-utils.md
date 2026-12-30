# 0012 — Self-hosted auth with `nuxt-auth-utils`

> **Status:** Accepted · **Date:** 2026-11-11 · **Owner:** Security & Architecture
> **Supersedes:** [ADR-0005](0005-managed-identity-and-cedar.md) Customer identity and Sessions sections only.
> ADR-0005's authorization decision (Cedar + RBAC/ABAC/ReBAC in `authorization-service`) remains in
> force. Service-to-service authentication is decided in
> [ADR-0013](0013-internal-service-authentication.md).

## Context

The earlier baseline used a managed OIDC provider for customer identity. The product decision is now
to **own authentication** and avoid third-party CIAM providers such as Clerk/Auth0/Entra External ID.
Athena still needs enterprise SSO federation later, but it must not be the default dependency.

The platform already has:

- a Nuxt 4 BFF that can hold an encrypted, `HttpOnly` session cookie;
- a tenant/identity service boundary;
- Cloudflare Workers + Postgres through Hyperdrive;
- a requirement for domain-scoped sessions when one platform serves many tenant domains.

## Decision

1. **Credentials and sessions are Athena-owned.**
   - `identity-service` stores users, password hashes, memberships and session records in Postgres.
   - Passwords use PBKDF2-HMAC-SHA256, 16-byte per-password salt, **100,000 iterations** (the
     maximum Cloudflare Workers WebCrypto accepts). The iteration count is stored in each hash;
     legacy hashes with more iterations (e.g. 210,000) verify where the runtime allows (Node) and are
     rehashed on the next login. Argon2id (WASM) is being evaluated as the replacement. No plaintext
     or reversible storage.
   - Login is rate-limited, uses uniform errors, and requires an active tenant membership.
2. **The Nuxt BFF uses `nuxt-auth-utils`.**
   - `replaceUserSession` (login) / `getUserSession` / `clearUserSession` manage the sealed cookie.
   - The cookie `athena-session` is sealed with a key derived from Nuxt's `appSecret`
     (`NUXT_APP_SECRET`, ≥ 32 characters) — `nuxt-auth-utils` 0.6 no longer reads a session
     password — and is `HttpOnly`, `SameSite=Lax`, `Secure`, `maxAge` 8 h, and **host-only** (no
     `Domain` attribute). The portal validates `NUXT_APP_SECRET` at start.
   - The portal re-validates the session with `identity-service` on every request (30 s per-isolate
     cache) and applies the live role.
   - The server-side `identity.sessions` row is the revocation authority; the cookie carries the
     session ID and tenant context.
3. **Sessions are scoped by domain.**
   - `akoma.example.com` and `beta.example.com` receive separate cookies because the browser is
     host-only.
   - `admin.akoma.example.com` is a separate surface and therefore a separate session.
   - The tenant middleware resolves the host through `tenant-service`; a session whose `tenantId`
     does not match the resolved tenant is cleared.
4. **Enterprise SSO remains optional.**
   - SAML/OIDC federation and SCIM can be added as adapters for enterprise tenants.
   - They do not replace the self-hosted credential store for tenants that do not use SSO.
5. **Platform operators still use Cloudflare Access.**
   - Workforce zero-trust is separate from customer authentication.

## Consequences

**Positive:** no CIAM vendor lock-in or per-MAU identity cost; full control of session lifetime,
tenant scoping and revocation; consistent with Cloudflare/Workers and Nuxt; easier local development.

**Negative:** Athena owns credential security, MFA, reset, lockout, breach response and compliance.
This requires rate limiting, MFA (passkeys/TOTP), audit, pen testing and a clear account-recovery
process before GA.

**Mitigations:** PBKDF2 with per-password salt; generic auth errors; tenant membership check;
host-only cookies; server-side session records; short absolute lifetime; audit; rate limits; MFA
next; external pen test.

## Alternatives considered

| Option                                | Why rejected                                                        |
| ------------------------------------- | ------------------------------------------------------------------- |
| Clerk/Auth0/Entra External ID         | Product decision: no managed CIAM dependency.                       |
| Keycloak self-hosted                  | Another cluster to operate; conflicts with low-ops Cloudflare goal. |
| Auth in the browser/localStorage      | XSS exposure; no server-side revocation.                            |
| Cookie-only session with no DB record | Cannot revoke reliably; no audit trail.                             |

## References

- [Identity & access](../architecture/security/identity-and-access.md)
- [Multi-tenancy](../architecture/system/multi-tenancy.md)
- [Drizzle & migrations](../architecture/data/drizzle-and-migrations.md)
