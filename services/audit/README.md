# @athena/audit-service

Tamper-evident audit events, hash chain and evidence export.

The audit log itself is built, but lives in the identity service (`audit.events`) for now.

This is a Phase 2 skeleton: health, security headers and service metadata only. Domain routes,
database access, authorization and tests arrive in the next increments.

```bash
pnpm --filter @athena/audit-service dev
```

See the [service catalog](../../docs/architecture/system/service-catalog.md).
