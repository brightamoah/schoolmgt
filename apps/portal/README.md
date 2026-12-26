# @athena/portal

Public site and staff entry for Athena. This is the migrated Nuxt 4 prototype.

The BFF under `server/` is the only backend the browser calls. It will own the opaque session
cookie and aggregate domain services; it must never contain SQL or business invariants.

```bash
pnpm --filter @athena/portal dev
```

See [frontend architecture](../../docs/architecture/system/frontend-architecture.md).
