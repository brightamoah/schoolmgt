# @athena/tenant-service

Tenant lifecycle, institutions, campuses, plans, entitlements, cells.

```bash
pnpm --filter @athena/tenant-service dev
pnpm --filter @athena/tenant-service test
```

Every `/internal/**` route requires the `x-athena-internal-token` header. Responses use the
`{ data }` envelope; errors carry an `UPPER_SNAKE` `statusText` and a plain-English `message`.

## Endpoints

| Method | Path | Input | Errors |
| --- | --- | --- | --- |
| GET | `/internal/v1/tenants/resolve?host=` | query | 404 |
| GET | `/internal/v1/tenants/:id/settings` | params | 404 `TENANT_NOT_FOUND` |
| PUT | `/internal/v1/tenants/:id/settings` | body | 404 `TENANT_NOT_FOUND` |
| GET | `/internal/v1/institutions?tenant_id=` | query | — |
| POST | `/internal/v1/institutions` | `institutionWithTenantInputSchema` | 404 `TENANT_NOT_FOUND`, 409 `CODE_TAKEN` |
| GET | `/internal/v1/institutions/:id?tenant_id=` | params + query | 404 `INSTITUTION_NOT_FOUND` |
| PUT | `/internal/v1/institutions/:id` | `institutionWithTenantInputSchema` | 404 `INSTITUTION_NOT_FOUND`, 409 `CODE_TAKEN`, `LAST_ACTIVE_INSTITUTION` |
| POST | `/internal/v1/institutions/:id/campuses` | `campusWithTenantInputSchema` | 404 `INSTITUTION_NOT_FOUND`, 409 `CODE_TAKEN`, `MAIN_CAMPUS_INACTIVE` |
| PUT | `/internal/v1/institutions/:id/campuses/:campus_id` | `campusWithTenantInputSchema` | 404 `INSTITUTION_NOT_FOUND`, `CAMPUS_NOT_FOUND`, 409 `CODE_TAKEN`, `MAIN_CAMPUS_INACTIVE`, `MAIN_CAMPUS_REQUIRED` |

### Institution rules

- Creating an institution also creates its active main campus (`MAIN`) in the same transaction.
- A tenant always keeps at least one `active` institution.
- Each institution has exactly one main campus, and it must be active. Marking another campus as
  main moves the flag; to deactivate the main campus, make another campus main first.
- There are no delete endpoints: other records reference campuses, so deactivate instead.
- All work runs inside `withTenant` (row-level security) and every query also filters on
  `tenant_id`. Institution writes lock the tenant row and campus writes lock the institution row,
  so the "last active institution" and "one main campus" checks cannot race.

See the [service catalog](../../docs/architecture/system/service-catalog.md).
