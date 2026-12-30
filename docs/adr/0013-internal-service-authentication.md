# 0013 — Internal service authentication

> **Status:** Accepted · **Date:** 2026-12-20 · **Owner:** Security & Architecture
> **Amends:** [ADR-0005](0005-managed-identity-and-cedar.md) Service-to-service section (signed service JWT
> remains the phase 2 target, not the current state)

## Context

Earlier documents described service-to-service calls as "short-lived signed service JWT, no shared
static secrets". That design was never implemented. Until 2026-12-20 the `/internal/**` routes of
every service were unauthenticated, and every service Worker was also reachable on its public
`*.workers.dev` and preview URLs, so anyone who knew a URL could call internal endpoints (signup,
session lookup, mail send) directly.

Constraints:

- Callers today are the portal BFF and `identity-service` (→ `notification-service`); the number of
  caller/callee pairs is small.
- Service bindings are account-internal, but a binding alone gives no caller identity and does not
  protect a Worker that is also publicly routable.
- Building a token-minting service, JWKS distribution and key rotation is a larger change than the
  immediate exposure warrants.

## Decision

### Phase 1 (implemented)

1. **Binding-only reachability.** Every internal service Worker sets `"workers_dev": false` and
   `"preview_urls": false` in `wrangler.jsonc`. Only `gateway` and the portal are publicly routable.
   Internal services are reached through service bindings only.
2. **Shared internal token on every `/internal/**` route.** Each service runs
   `src/middleware/internalAuth.ts`, which:
   - normalises the request path (URL-decoded, lower-cased, duplicate slashes collapsed) before
     deciding whether it is an internal route, so encoded or doubled paths cannot bypass the check;
   - requires the header `x-athena-internal-token` and compares it in constant time
     (`packages/platform/src/internal.ts`);
   - rejects the call when the configured token is missing or shorter than 32 characters (fail
     closed).
3. **Configuration.** Services read `NITRO_INTERNAL_SERVICE_TOKEN`; the portal reads
   `NUXT_INTERNAL_SERVICE_TOKEN`. One value per environment; values are never shared between
   environments. The portal `callService` helper (`apps/portal/server/utils/services.ts`) and the
   identity → notification client (`services/identity/src/utils/notify.ts`) send the header.
4. **No public API documentation.** `openAPI.production: false` in every service: OpenAPI/Swagger
   are served only by `nitro dev`, never by a deployed Worker.
5. **Callee still authorizes.** The token proves "an Athena service in this environment", not which
   service or which user. Tenant and user context in the request are still validated by the callee.

### Phase 2 (target)

- Per-caller, audience-scoped, short-lived signed tokens (`iss`, `aud` = target service, `sub` =
  calling service, `tenant_id`, `scope`, `trace_id`, `exp ≤ 60 s`), verified by every callee against
  published public keys. This restores attribution and least privilege per caller.
- The gateway strips any inbound internal headers from public traffic.

### Rotation (both phases)

- Rotation uses a **dual-token window**: callees accept the current and the next token, callers are
  switched to the next token, then the old token is removed. Phase 1 middleware accepts a single
  token today; dual-token acceptance and rotation tooling are not yet implemented and are tracked as
  follow-ups.
- Rotate at least every 90 days and immediately on suspected exposure.

## Consequences

**Positive:** closes the unauthenticated internal surface immediately; no extra service or key
infrastructure; internal services are no longer publicly routable; constant-time comparison and
path normalisation avoid the obvious bypasses.

**Negative:** a single shared secret per environment has **no per-caller attribution** and a large
blast radius — any compromised Worker in the environment can call any internal route. Rotation is
manual until dual-token acceptance ships.

**Risks and follow-ups:** implement dual-token acceptance + rotation runbook; move to phase 2 signed
tokens before additional callers (gateway, finance, partner integrations) are added; add a test that
every service rejects `/internal/**` without the header and with encoded-path variants.

## Alternatives considered

| Option                                  | Why rejected (for now)                                                    |
| --------------------------------------- | ------------------------------------------------------------------------- |
| Signed service JWT immediately          | Requires signer, key distribution and rotation; deferred to phase 2.      |
| Rely on service bindings alone          | No defence if a Worker is publicly routable or misconfigured.             |
| mTLS between Workers                    | Not available for service bindings; suited to external partners instead. |
| Cloudflare Access service tokens        | Adds per-request Access dependency; does not give per-service audiences.  |

## References

- [Identity & access, section 2.3](../architecture/security/identity-and-access.md)
- [Security architecture](../architecture/security/security-architecture.md)
- [Integration & events](../architecture/system/integration-and-events.md)
- [Hosting services](../guides/hosting-services.md)
