# @athena/identity-service

Users, memberships, sessions, invitations and account lifecycle.

```bash
pnpm --filter @athena/identity-service dev
pnpm --filter @athena/identity-service test
```

Every route lives under `/internal/v1/**` and requires the internal service token. Queries live in
`src/queries/<schema>/<entity>.ts`; tenant-scoped work runs inside `withTenant` (row-level
security). Emails are sent through the notification service after the transaction commits, with
links built from a tenant origin checked by `requireTenantOrigin`.

## Auth and account

`auth/signup`, `auth/login`, `auth/logout`, `auth/verify-email`, `auth/resend-verification`,
`auth/forgot-password`, `auth/reset-password`, `auth/change-password`, `auth/session/[id]`,
`account/profile` (GET/PUT), `account/sessions` (list, revoke, revoke-others).

## Two-step sign-in, organogram and audit log

| Route | Permission |
| --- | --- |
| `account/two-factor/{start,confirm,recovery-codes,disable}`, `auth/two-factor` | the account itself |
| `DELETE people/members/[user_id]/two-factor` | `people.manage` |
| `GET organisation/positions` | `organisation.view` |
| other `organisation/positions` routes | `organisation.manage` |
| `GET audit`, `GET audit/export` | `audit.view` |

`NITRO_TWO_FACTOR_ENCRYPTION_KEY` encrypts the authenticator secrets. Keep it: changing it locks out
everyone who uses two-step sign-in. See sections 6m–6o of `docs/guides/code-guide.md`.

## People and invitations

Management routes take `tenant_id` + `session_id`; the actor and their role are resolved from the
live session (`requireSessionUser`) and checked with `hasPermission` from `@athena/contracts`.

| Route | Permission | Errors |
| --- | --- | --- |
| `GET people/members` | `people.view` | `FORBIDDEN` |
| `GET people/staff` | `people.view`, `academics.manage`, `schedule.manage`, `organisation.manage` or `audit.view` | `FORBIDDEN` |
| `PUT people/members/[user_id]` | `people.manage` | `FORBIDDEN`, `ROLE_NOT_ALLOWED`, `SELF_CHANGE`, `MEMBER_PENDING`, `LAST_ADMIN`, `MEMBER_NOT_FOUND` |
| `GET people/invitations` | `people.view` | `FORBIDDEN` |
| `POST people/invitations` | `people.manage` | `FORBIDDEN`, `APP_URL_INVALID`; per person in `refused`: `ROLE_NOT_ALLOWED`, `ALREADY_MEMBER`, `INVITATION_EXISTS` |
| `PUT people/invitations/[id]` | `people.manage` | `FORBIDDEN`, `ROLE_NOT_ALLOWED`, `INVITATION_NOT_FOUND`, `INVITATION_CLOSED`, `ALREADY_MEMBER`, `ACCOUNT_DISABLED`, `INVITATION_EXISTS` |
| `POST people/family-access-bulk` | `learners.manage` | `FORBIDDEN`, `APP_URL_INVALID`; per person in `refused`: `ACCOUNT_DISABLED`, `INVITATION_EXISTS`, `RESEND_TOO_SOON` |
| `POST people/invitations/[id]/resend` | `people.manage` | `FORBIDDEN`, `ROLE_NOT_ALLOWED`, `INVITATION_NOT_FOUND`, `INVITATION_CLOSED`, `RESEND_TOO_SOON` |
| `POST people/invitations/[id]/revoke` | `people.manage` | `FORBIDDEN`, `INVITATION_NOT_FOUND`, `INVITATION_CLOSED` |
| `POST people/invitations/preview` | invitation token | `INVITATION_INVALID` |
| `POST people/invitations/accept` | invitation token | `INVITATION_INVALID`, `PASSWORD_REQUIRED` |

Rules:

- Only a tenant admin may grant, change or remove the tenant admin role, or change a tenant admin's
  status. The last active tenant admin cannot be demoted or disabled (the admin rows are locked
  `FOR UPDATE`, so concurrent demotions serialize). Nobody can change their own membership.
- Disabling a member revokes their sessions in the tenant in the same transaction.
- Invitations store only the SHA-256 hash of the emailed token, expire after 7 days and can be
  resent once a minute (resend rotates the token). One open invitation per address and tenant.
- Correcting an invitation revokes it and creates a new one in the same transaction, so the old link stops working
  exactly when the new one exists. A refusal leaves the old one open.
- Accepting consumes the invitation with a conditional update. A new address gets a verified
  account; an unverified account must choose a password (it replaces any password set before the
  inbox was proven, and all its sessions and tokens are revoked); a verified account keeps its
  password. A pending self-signup membership becomes active with the invited role; an active
  membership keeps its current role; a disabled membership is never revived (`INVITATION_INVALID`).
