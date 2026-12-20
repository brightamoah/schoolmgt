# @athena/notification-service

Transactional email for Athena. Owns tenant SMTP settings and picks the sender for each message:

1. **Tenant SMTP** when the institution has saved and active mail settings.
2. **Application SMTP** otherwise — used during signup, verification, invitations and any
   pre-onboarding action.

Delivery uses [`worker-mailer`](https://github.com/zou-yu/worker-mailer) on Cloudflare Workers
(`nodejs_compat` + `cloudflare:sockets`). In local Node development the module cannot open SMTP
sockets, so messages are logged to the console instead of being sent.

```bash
pnpm --filter @athena/notification-service dev
```

## Endpoints

| Method | Path                                    | Purpose                                                |
| ------ | --------------------------------------- | ------------------------------------------------------ |
| POST   | `/internal/v1/mail/send`                | Send a templated transactional email for a tenant      |
| GET    | `/internal/v1/mail/settings?tenant_id=` | Read effective settings (password never returned)      |
| PUT    | `/internal/v1/mail/settings`            | Save tenant SMTP settings (password encrypted at rest) |
| POST   | `/internal/v1/mail/settings/test`       | Send a test message with the effective settings        |

## Security

- SMTP passwords are encrypted with AES-256-GCM using `NITRO_MAIL_ENCRYPTION_KEY`.
- API responses never include the stored password.
- The encryption key is required at start; missing configuration fails the process.
