# Identity & Access

> **Status:** Accepted · **Owner:** Security & Identity · **Version:** 3.0
>
> Authentication answers _who_. Authorization answers _what, where and on whose behalf_. Athena
> **owns authentication**: `identity-service` stores credentials, memberships and session records;
> the Nuxt BFF uses `nuxt-auth-utils` for an encrypted, host-only session cookie; and
> `authorization-service` makes every access decision. No managed CIAM provider is required.

## 1. Identity model

| Actor                    | Mechanism                                     | Notes                                                             |
| ------------------------ | --------------------------------------------- | ----------------------------------------------------------------- |
| Parents, learners, staff | Self-hosted credentials in `identity-service` | PBKDF2-HMAC-SHA256, per-password salt; tenant membership required |
| Enterprise schools       | Optional SAML/OIDC federation + SCIM          | Adapter, not the default; tenant domain verification              |
| Platform operators       | Cloudflare Access + MFA                       | Separate from customer identity; break-glass audited              |
| Services                 | Shared internal token (phase 1, [ADR-0013](../../adr/0013-internal-service-authentication.md)) | Binding-only reachability; signed per-caller tokens in phase 2    |
| Partners                 | OAuth2 client credentials / mTLS              | Scoped API access                                                 |

**Why own identity:** product decision to avoid CIAM vendor lock-in and per-MAU cost. The trade-off
is explicit: Athena owns password security, MFA, reset, lockout, breach response and pen testing.
These are release gates, not later hardening.

## 2. Authentication flows

### 2.1 Browser (self-hosted + Nuxt BFF)

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Nuxt BFF
  participant T as tenant-service
  participant I as identity-service
  participant P as Postgres

  B->>A: POST /api/auth/login (host = akoma.example.com)
  A->>T: resolve host → tenant
  T-->>A: tenant { id, slug, name }
  A->>I: login(email, password, tenant_id)
  I->>P: load user + membership
  I->>I: verify PBKDF2 password hash
  I->>P: insert identity.sessions row
  I-->>A: user, session_id, expires_at
  A->>A: setUserSession (nuxt-auth-utils)
  A-->>B: Set-Cookie: host-only, HttpOnly, SameSite=Lax
```

Rules:

- Password hashes use PBKDF2-HMAC-SHA256 with a 16-byte per-password salt and **100,000
  iterations** — the maximum Cloudflare Workers WebCrypto accepts. The iteration count is stored in
  the hash, so it can be raised later. Legacy hashes with a higher count (e.g. 210,000) verify only
  where the runtime allows it (Node) and are rehashed at 100,000 on the next successful login.
  Argon2id (WASM) is under evaluation as the long-term replacement.
- **Temporary:** while hosting is on the Workers Free plan (10 ms of CPU per request) the count is set to
  10,000 in `packages/platform/src/password.ts`. Switch it back to 100,000 before real people use the
  system ([production to-dos](../../guides/hosting-services.md#production-to-dos-before-real-learner-data-goes-in)).
- Logins for unknown emails run a dummy PBKDF2 verification so response time does not reveal
  whether an account exists.
- Login requires, in order: a tenant in an open status (`trial`, `active`, `past_due`) resolved
  from the request host, a correct password, a **verified email** (`403 EMAIL_NOT_VERIFIED` is
  returned only after the password is correct), an active user, and an active membership in that
  tenant.
- Errors are otherwise uniform (“Invalid email or password”); no account enumeration.
- The cookie `athena-session` is `HttpOnly`, `Secure`, `SameSite=Lax`, **host-only** (no `Domain`
  attribute) and has `maxAge` 8 h, equal to the identity session TTL. `nuxt-auth-utils` 0.6 seals it
  with a key derived from Nuxt's `appSecret` (**`NUXT_APP_SECRET`**, 32+ characters, validated at
  server start by `server/plugins/00.validateEnv.ts`). `NUXT_SESSION_PASSWORD` is not used.
- The cookie carries `sessionId`, `user` and tenant context; `identity.sessions` is the revocation
  authority and the portal re-validates it on every request (section 3).
- Login uses `replaceUserSession`, so a new sealed session replaces any previous one (no fixation).
- Rate limiting is implemented in the portal (`enforceRateLimit`) for login, signup, forgot
  password, resend verification, reset password, verify email, change password and the admin mail
  test. Each request is limited **per client IP and per subject** (email or user ID) within the
  tenant using the Workers Rate Limiting binding `AUTH_RATE_LIMITER` (10 requests / 60 s per key).
  Limits are approximate and per Cloudflare location. An in-memory fallback exists only in
  development; a missing binding outside development fails closed with `503`.
- `identity-service` additionally throttles forgot-password, resend-verification and
  complete-signup mail to **3 per user and purpose per 15 minutes**.
- Turnstile guards sign-up, password reset and applications once both keys are set. Each token is bound to
  its form and to the school's address (`server/utils/humanCheck.ts`).
- Not yet implemented: audit events for auth actions. These are release gates for GA (see section 4 and the roadmap).

### 2.1.1 Implemented account lifecycle

| Flow                | Portal route                         | Identity route                               | Notes                                                                       |
| ------------------- | ------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------- |
| Signup              | `POST /api/auth/signup`              | `POST /internal/v1/auth/signup`              | Gated by `tenant.self_signup_enabled`; uniform response (see below)         |
| Verify email        | `POST /api/auth/verify-email`        | `POST /internal/v1/auth/verify-email`        | Single-use token, 24-hour TTL; activates the user and membership            |
| Resend verification | `POST /api/auth/resend-verification` | `POST /internal/v1/auth/resend-verification` | Always returns success; no account enumeration                              |
| Forgot password     | `POST /api/auth/forgot-password`     | `POST /internal/v1/auth/forgot-password`     | Always returns success; 1-hour token; active members only                   |
| Reset password      | `POST /api/auth/reset-password`      | `POST /internal/v1/auth/reset-password`      | Revokes every session; sends a security notice                              |
| Change password     | `POST /api/auth/change-password`     | `POST /internal/v1/auth/change-password`     | Requires the current password; revokes other sessions                       |

Tokens are 256-bit random values. Only a SHA-256 hash is stored in `identity.auth_tokens`; the raw
token exists only in the emailed link. Tokens are single-use, purpose-scoped (`email_verification`,
`password_reset`) and tenant-scoped, and issuing a new token invalidates the previous one. A token
is consumed atomically (`update … set used_at = now() where used_at is null and expires_at > now()
returning …`), and every multi-step auth write (consume token, update user/membership, revoke
sessions) runs in one `withTenant` transaction, so concurrent replays cannot both succeed.

**Signup is uniform.** `POST /internal/v1/auth/signup` returns the same response in every case (no
`409`, no enumeration):

| Case                           | What happens                                                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New email                      | Creates an invited user + invited membership and sends a verification email.                                                                                                                                  |
| Existing **verified** account  | Nothing is created; an `account_exists` email with sign-in and reset links is sent to the address.                                                                                                            |
| Existing **unverified** account | The submitted password is **discarded**; a `complete_signup` email with a 1-hour set-password (`password_reset`) link is sent. Completing it verifies the email and activates the user and membership. |

Discarding the password for unverified accounts prevents **account pre-hijacking**: an attacker who
registers someone else's address first cannot keep a password the real owner never chose.

**Cross-tenant credential consequence.** `identity.users` is a global table: one account (email +
password) has memberships in many tenants, so changing or resetting the password in one school
changes it for every school the user belongs to, and revokes the user's sessions in every tenant
(see RLS user context in [multi-tenancy](../system/multi-tenancy.md)). Signup in a second
tenant for an existing verified email does not create a new password.

> **Open decision — self-selected roles.** Self-signup currently lets the user choose `learner` or
> `guardian`. This conflicts with section 8.1 ("no self-claim") and with consent requirements for minors.
> Until the product decision is made, the self-selected role grants no access to learner records
> (`guardian_of` still requires institution approval), and `tenant.self_signup_enabled` should stay
> off for production tenants. Options: (a) self-signup creates a role-less member that an admin
> assigns; (b) guardian-only self-signup, learners invited by the institution; (c) keep as is with
> age/consent capture. Owner: Product + Security.

### 2.1.2 Outbound email and SMTP selection

All auth mail goes through `notification-service`, never directly from a route:

```text
identity-service --service binding--> notification-service --> tenant SMTP or application SMTP
```

| Stage                                                                | Sender                                      |
| -------------------------------------------------------------------- | ------------------------------------------- |
| Signup, verification, password reset before a school configures mail | Application default SMTP                    |
| Any mail after the school saves active SMTP settings                 | That school's SMTP server and From identity |

Tenant SMTP settings are restricted:

- The host must be a public DNS name; IP literals and `.localhost`, `.local` and `.internal` names
  are rejected. The port must be **465** (implicit TLS) or **587** (STARTTLS); the TLS mode is
  derived from the port and cannot be turned off. The application default SMTP follows the same
  rules.
- The password is encrypted with **AES-256-GCM**. The key is derived with HKDF-SHA256 from the master
  secret (`salt = "athena:secret-encryption:v2"`, `info = "athena:aes-256-gcm:key-v<n>"`), the IV is
  96 bits and random, and the additional authenticated data is
  `notification.mail_settings:<tenant_id>`, so a ciphertext copied to another tenant's row fails to
  decrypt. Stored format: `v2.<keyVersion>.<iv>.<ciphertext>`; the `password_key_version` column
  mirrors the key version. Legacy `v1` ciphertexts decrypt with key version 1.
- Key rotation: set `NITRO_MAIL_ENCRYPTION_KEY` to the new master and
  `NITRO_MAIL_ENCRYPTION_KEY_VERSION` to its version, and list old keys in
  `NITRO_MAIL_ENCRYPTION_PREVIOUS_KEYS` (`"<version>:<key>,…"`) until every row is re-encrypted.
- The API never returns the password. Tenant administrators see only the sender identity of the
  platform default SMTP, never its host or username.

Institution administrators manage the configuration at **Admin → Institution email settings**,
including a test send (rate-limited). Delivery uses `worker-mailer` over Cloudflare sockets; in
local Node development `src/dev/sockets.ts` provides the same sockets, and made-up servers or addresses are only printed.

A school's mail goes through a queue after the request was answered: a delivery failure does not roll back the
account change. See the code guide, section 7.

Not yet implemented (open risks): DNS-resolution checks that block SMTP hosts resolving to private
or link-local ranges, and SPF/DKIM verification that a tenant's From domain is one the tenant
controls.

Links in emails are built from the **resolved tenant host** (`getTenantAppUrl`, `https` in
production), never from the request `Host` or `X-Forwarded-Host` headers. `identity-service`
(`requireTenantOrigin`) checks that the `app_url` host is a verified domain of that tenant and
requires `https` outside development, so reset and verification links cannot be poisoned.

## 2.2 API clients

- OAuth2 client credentials for server-to-server; scoped access tokens (≤ 15 min).
- API keys for simple integrations: hashed at rest, prefix shown once, scopes, expiry, last-used,
  rotation and revocation.
- No API key in URLs or logs.
- Rate limits per client and tenant.

### 2.3 Service-to-service

Decided in [ADR-0013](../../adr/0013-internal-service-authentication.md).

**Phase 1 (implemented):**

- Internal service Workers are reachable only through service bindings (`workers_dev: false`,
  `preview_urls: false`); only `gateway` and the portal are public.
- Every `/internal/**` route requires `x-athena-internal-token`, compared in constant time against
  `NITRO_INTERNAL_SERVICE_TOKEN` (portal: `NUXT_INTERNAL_SERVICE_TOKEN`, ≥ 32 characters, one value
  per environment). The path is decoded, lower-cased and de-duplicated before the check.
- The token is a shared secret: it identifies "an Athena service in this environment", not a
  specific caller. Rotation uses a dual-token window (tooling not yet implemented).
- OpenAPI/Swagger are served only in `nitro dev`, never in production.

**Phase 2 (target):** per-caller, audience-scoped signed tokens:

```text
Authorization: Bearer <service-token>
{
  "iss": "https://auth.athena.internal",
  "aud": "student-service",
  "sub": "billing-service",
  "tenant_id": "...",
  "scope": "student:read enrolment:read",
  "trace_id": "...",
  "iat": ...,
  "exp": ...   // ≤ 60 seconds
}
```

- Signed with a platform key; public keys in JWKS (Secrets Store/KV).
- Verified by every service: signature, audience, expiry, tenant, scope.
- A service token (phase 1 or 2) is **identity, not permission**; the callee still authorizes.
- Gateway strips inbound internal headers; only the gateway/BFF can mint user context.

## 3. Sessions

| Property            | Value                                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cookie              | `athena-session` (sealed by `nuxt-auth-utils` with a key derived from `NUXT_APP_SECRET`), `HttpOnly`, `Secure`, `SameSite=Lax`, **host-only** (no `Domain`), `maxAge` 8 h |
| Session ID          | UUIDv7 stored in `identity.sessions`; never a JWT                                                                                                            |
| Authority           | `identity-service` Postgres (`identity.sessions`)                                                                                                            |
| Re-validation       | Portal middleware `01.session.ts` on every page/API request: tenant match, expiry, then identity `GET /internal/v1/auth/session/:id?tenant_id=`              |
| Cache               | Validation result cached 30 s per isolate; KV/DO snapshot later                                                                                              |
| Revocation          | `revoked_at` in Postgres; BFF clears the cookie; DO invalidation later                                                                                       |
| Idle timeout        | 30 min (admin 15 min) — planned; current absolute lifetime 8 h                                                                                               |
| Absolute lifetime   | 8 h (admin 8 h)                                                                                                                                              |
| Rotation            | New session ID on login; rotation on privilege change planned                                                                                                |
| Concurrent sessions | One per host/domain by default; device list planned                                                                                                          |
| CSRF                | `SameSite=Lax` + origin check for state-changing requests; double-submit token later                                                                         |

Revocation flow:

```mermaid
sequenceDiagram
  participant A as Admin
  participant I as identity-service
  participant D as DO (SessionRevoker)
  participant K as KV
  A->>I: revoke user/device/all
  I->>I: set revoked_at, bump version
  I->>D: publish revocation
  D->>K: delete session snapshot
  Note over K: next request revalidates with identity-service
```

- Current implementation: the identity session check requires an unexpired, unrevoked session, an
  active user and an active membership, and returns the **live role**. The portal clears the cookie
  when the check fails and applies role changes to the session; admin checks use the refreshed role.
  Because results are cached for 30 s per isolate, revocation, suspension and role changes take
  effect within **≤ 30 s**. Immediate DO/KV invalidation is the next hardening step.
- Password/MFA change, role escalation and suspected compromise revoke all sessions.
- "Remember me" is not offered for admin; parent/learner may opt into a longer window later with
  re-authentication for sensitive actions.

## 4. MFA and assurance

| Level    | Meaning                                     | Required for                                        |
| -------- | ------------------------------------------- | --------------------------------------------------- |
| **AAL1** | Single factor (password/passkey without UV) | Low-risk read-only                                  |
| **AAL2** | Two factors (password + TOTP/passkey)       | All staff, finance, admin                           |
| **AAL3** | Phishing-resistant (passkey/security key)   | Privileged admin, break-glass, high-value approvals |

- Passkeys/WebAuthn preferred; TOTP fallback; recovery codes single-use.
- SMS OTP is discouraged and disabled by default; allowed only with risk acceptance.
- Step-up authentication for: refunds, credit notes, role changes, transcript issuance, bulk export,
  bank detail changes, tenant deletion.
- Step-up freshness ≤ 5 min for the action; re-prompt after.
- MFA reset requires identity verification and is audited; helpdesk cannot bypass silently.

## 5. Authorization model

### 5.1 Three lenses

```mermaid
flowchart TB
  R[RBAC<br/>role → permission] --> D{Decision}
  A[ABAC<br/>attributes: tenant, institution, campus, section, classification] --> D
  B[ReBAC<br/>guardian_of, teacher_of, assigned_to, approver_of] --> D
  P[Cedar policy<br/>deny overrides, obligations] --> D
  D -->|allow| Y[Permit + obligations]
  D -->|deny| N[403 / 404]
```

| Lens   | Answers                               | Example                                                          |
| ------ | ------------------------------------- | ---------------------------------------------------------------- |
| RBAC   | What can this role generally do?      | `teacher` has `assessment:mark`                                  |
| ABAC   | Which records?                        | Only sections in the teacher's institution and assigned sections |
| ReBAC  | On whose behalf / relationship?       | `guardian_of` the learner; `teacher_of` the section              |
| Policy | Are there explicit denies/conditions? | Cannot approve own refund; cannot export restricted data         |

### 5.2 Permission catalog (excerpt)

| Resource:action      | Sensitive | Typical roles                                            |
| -------------------- | --------- | -------------------------------------------------------- |
| `student:read`       | —         | teacher, registrar, admin, guardian (own), learner (own) |
| `student:write`      | ✅        | registrar, admin                                         |
| `student:export`     | ✅        | registrar, admin (step-up)                               |
| `enrolment:create`   | ✅        | registrar, admin                                         |
| `attendance:record`  | —         | teacher, assistant                                       |
| `assessment:mark`    | ✅        | teacher (assigned)                                       |
| `assessment:publish` | ✅        | head of department, exam officer                         |
| `transcript:issue`   | ✅        | registrar (step-up)                                      |
| `invoice:read`       | —         | finance, guardian (own)                                  |
| `invoice:issue`      | ✅        | billing officer                                          |
| `invoice:void`       | ✅        | finance manager                                          |
| `payment:refund`     | ✅        | finance manager (dual approval)                          |
| `role:assign`        | ✅        | tenant admin, institution admin (scoped)                 |
| `report:export`      | ✅        | admin, auditor (scoped)                                  |
| `health:read`        | ✅        | nurse, safeguarding lead                                 |
| `safeguarding:read`  | ✅        | designated safeguarding lead                             |
| `audit:read`         | ✅        | auditor, tenant admin                                    |
| `tenant:admin`       | ✅        | tenant admin                                             |

The catalog is code (reviewed); roles are data (tenant-configurable within allowed bundles).

### 5.3 Role examples

| Role                 | Scope       | Notes                                                                      |
| -------------------- | ----------- | -------------------------------------------------------------------------- |
| `platform_admin`     | platform    | Not a role: an account of its own in `platform.operators`, with its own address, short sessions and a compulsory authenticator code. School accounts never work there. Owners manage the team; members only schools and requests |
| `tenant_admin`       | tenant      | Manages tenant settings, roles, billing; no health/safeguarding by default |
| `institution_admin`  | institution | Manages one school/campus                                                  |
| `principal`          | institution | Academic oversight, approvals                                              |
| `registrar`          | institution | Admissions, records, transcripts                                           |
| `admissions_officer` | institution | Applications, offers                                                       |
| `teacher`            | section     | Attendance, marks, resources for assigned sections                         |
| `teaching_assistant` | section     | Limited marks/attendance                                                   |
| `finance_officer`    | institution | Invoices, payments, reports                                                |
| `bursar`             | institution | Finance manager approvals                                                  |
| `hr_officer`         | institution | Staff records, leave                                                       |
| `payroll_officer`    | institution | Payroll preparation (not approval)                                         |
| `librarian`          | campus      | Library operations                                                         |
| `transport_manager`  | institution | Routes, vehicles, drivers                                                  |
| `hostel_warden`      | hostel      | Allocations, roll-call                                                     |
| `nurse`              | institution | Health records                                                             |
| `counselor`          | institution | Support plans (restricted)                                                 |
| `guardian`           | student     | Own children only, verified                                                |
| `learner`            | self        | Own record, age-appropriate                                                |
| `auditor`            | tenant      | Read-only evidence, time-bound                                             |
| `integration`        | tenant      | Scoped API/service account                                                 |

### 5.4 Cedar policy example

```cedar
// Only assigned teachers may read a student's assessment record,
// and only within the same tenant and institution.
permit (
  principal,
  action == Action::"assessment:read",
  resource is Assessment
) when {
  principal.tenant_id == resource.tenant_id &&
  principal.institution_id == resource.institution_id &&
  (principal.role == "teacher" || principal.role == "head_of_department") &&
  context.relationship == "teacher_of" &&
  context.section_id == resource.section_id
};

// Explicit deny: no one approves their own refund.
forbid (
  principal,
  action == Action::"payment:refund",
  resource is Refund
) when {
  principal.user_id == resource.requested_by
};
```

Cedar forbids override permits. Policies are versioned, tested with allow/deny vectors, and
published atomically.

### 5.5 Decision flow

```mermaid
sequenceDiagram
  participant S as Service
  participant Z as authorization-service
  participant C as KV decision cache
  participant G as ReBAC graph (Postgres)
  participant P as Cedar engine

  S->>Z: check(principal, action, resource, context)
  Z->>C: lookup (tenant, policy version, principal, action, resource)
  alt cache hit
    C-->>Z: decision
  else miss
    Z->>G: relationship check
    Z->>P: policy evaluation
    P-->>Z: allow/deny + obligations
    Z->>C: store short TTL (≤ 60s)
  end
  Z-->>S: decision + obligations + policy version
```

- Deny by default if the PDP is unavailable for sensitive actions.
- Cache keys include tenant, principal, permission, resource type/ID and policy version.
- Role/relationship changes bump the policy/user version; cache entries become unreachable.
- Batch checks are supported for list pages; results are filtered server-side.
- Services must not implement ad-hoc authorization logic; they call the PDP or use generated
  predicates.

## 6. Row and field-level access

- **Rows:** SQL predicates derived from scope + relationship, plus RLS.
- **Fields:** restricted fields (health, safeguarding, national ID, bank details) are omitted unless
  the principal has `field:read:<classification>`; the API returns a redacted DTO.
- **Lists:** filter by authorized IDs or a SQL `EXISTS` on relationship tuples; never fetch all then
  filter in memory.
- **Exports:** re-check authorization at export time; watermark; audit; restrict volume.
- **Search:** index only fields the principal may see; tenant + scope filters applied in the query.

## 7. Tenant switching and delegated administration

- A user with memberships in multiple tenants selects one at login or via a switcher.
- Switching issues a new session context (new session ID), re-checks MFA assurance and audits.
- Roles are per tenant/institution; a tenant admin cannot grant platform roles.
- Delegated admin: a head teacher can manage staff roles within their institution only.
- A guardian linked to children in two tenants sees only the active tenant's children.
- Cross-tenant IDs return 404; attempts are logged as security events.

## 8. Guardian and learner onboarding

### 8.1 Guardian

1. Institution creates/invites guardian by email/phone.
2. Invite is single-use, expiring, bound to the tenant and learner.
3. Guardian authenticates (or creates an account) and verifies identity.
4. Relationship is `pending` until institution approval or a verified invite code.
5. Only then does `guardian_of` grant access to the learner.
6. Multiple guardians per learner are allowed; permissions differ (pickup, billing, communications).

No self-claim by guessing a student number. No directory search that reveals learners.

### 8.2 Learner

- Age-appropriate accounts; under-13 accounts may be managed by the institution/guardian.
- Minimal PII; no public profile; messaging moderated.
- Learner cannot change legal name/DOB; requests go through the registrar.
- Access to results only after publication.
- Alumni access is read-only and consent-based.

## 9. SCIM and enterprise federation

| Feature           | Behaviour                                                         |
| ----------------- | ----------------------------------------------------------------- |
| SCIM 2.0 Users    | Create/update/deactivate; idempotent; mapped to tenant            |
| SCIM Groups       | Map to roles/teams; least privilege                               |
| SAML/OIDC         | Domain verification; signed assertions; JIT provisioning optional |
| Deprovisioning    | Immediate session revocation + role removal; audit                |
| Attribute mapping | Explicit, validated; no silent overwrite of authoritative fields  |
| Break-glass       | Local tenant admin account retained for IdP outage, MFA-protected |

## 10. Break-glass and support access

- Requires ticket ID, tenant approval (or emergency approval), MFA/AAL3, time-bound role.
- Read-only by default; writes need a second approver.
- Persistent banner; tenant admin can revoke.
- All actions audited with operator, tenant, reason, ticket, trace.
- Sessions expire automatically (≤ 4 h); no standing access.
- Break-glass use triggers a security alert.

## 11. Testing matrix

| Test                                      | Expected                        |
| ----------------------------------------- | ------------------------------- |
| No token                                  | 401                             |
| Expired token                             | 401                             |
| Wrong audience/service                    | 401                             |
| Valid token, missing permission           | 403                             |
| Valid permission, wrong tenant            | 404                             |
| Valid permission, wrong section (teacher) | 403                             |
| Guardian accesses non-linked child        | 404                             |
| Learner accesses another learner          | 404                             |
| Revoked session                           | 401 within 30 s                 |
| Step-up required, AAL1                    | 403 with `step_up_required`     |
| Role change                               | Cache invalidated; new decision |
| Cross-tenant ID in body                   | Ignored/rejected                |
| Export without scope                      | 403 + audit                     |
| Break-glass expired                       | 401                             |

Every service runs these for its routes; the security team samples quarterly.

## 12. Anti-patterns

| Anti-pattern                                         | Why                                        |
| ---------------------------------------------------- | ------------------------------------------ |
| JWT in `localStorage`                                | XSS steals long-lived credentials          |
| Authorization in the UI only                         | Trivially bypassed                         |
| `tenant_id` from request body                        | Cross-tenant access                        |
| Role checks scattered in code                        | Inconsistent, unauditable                  |
| Shared service secret without rotation, per-environment separation or binding-only reachability | No attribution, blast radius |
| Permanent support access                             | Insider risk                               |
| Trusting internal network                            | Zero trust; a compromised Worker is inside |
| SMS-only MFA for admins                              | SIM swap                                   |
| Password reset that reveals accounts                 | Enumeration                                |
| Caching authorization decisions without invalidation | Stale access after revocation              |
