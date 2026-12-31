# Service API Explorer

> **Status:** Living · **Owner:** API Guild · **Updated:** 2026-12-29
>
> Every service generates its OpenAPI 3.1 document from **Nitro route metadata** and serves a
> **Swagger UI** — in local development (`nitro dev`) only. Deployed Workers never serve
> `/openapi.json` or `/docs`. There is no hand-maintained central spec to update when a route is added.

## 1. List services and URLs

```bash
pnpm apis
```

```text
Athena service APIs
===================
portal           http://localhost:3000/docs   http://localhost:3000/openapi.json   http://localhost:3000/api/health
academic         http://localhost:3008/docs   http://localhost:3008/openapi.json   http://localhost:3008/health
audit            http://localhost:3005/docs   http://localhost:3005/openapi.json   http://localhost:3005/health
authorization    http://localhost:3004/docs   http://localhost:3004/openapi.json   http://localhost:3004/health
gateway          http://localhost:3001/docs   http://localhost:3001/openapi.json   http://localhost:3001/health
identity         http://localhost:3003/docs   http://localhost:3003/openapi.json   http://localhost:3003/health
notification     http://localhost:3006/docs   http://localhost:3006/openapi.json   http://localhost:3006/health
tenant           http://localhost:3002/docs   http://localhost:3002/openapi.json   http://localhost:3002/health
translation      http://localhost:3007/docs   http://localhost:3007/openapi.json   http://localhost:3007/health
```

## 2. Open the UI

```bash
pnpm dev
# then open:
http://localhost:3001/docs
```

Or one service:

```bash
pnpm --filter @athena/tenant-service dev
# http://localhost:3002/docs
```

| Service       | Port | Swagger UI | OpenAPI JSON    | Health                      |
| ------------- | ---- | ---------- | --------------- | --------------------------- |
| portal        | 3000 | `/docs`    | `/openapi.json` | `/api/health`               |
| gateway       | 3001 | `/docs`    | `/openapi.json` | `/health`, `/api/v1/health` |
| tenant        | 3002 | `/docs`    | `/openapi.json` | `/health`                   |
| identity      | 3003 | `/docs`    | `/openapi.json` | `/health`                   |
| authorization | 3004 | `/docs`    | `/openapi.json` | `/health`                   |
| audit         | 3005 | `/docs`    | `/openapi.json` | `/health`                   |
| notification  | 3006 | `/docs`    | `/openapi.json` | `/health`                   |
| translation   | 3007 | `/docs`    | `/openapi.json` | `/health`                   |
| academic      | 3008 | `/docs`    | `/openapi.json` | `/health`                   |

## 3. How generation works

Nitro v3 has built-in OpenAPI support. Each service enables it in `nitro.config.ts`:

```ts
experimental: { openAPI: true },
openAPI: {
  route: '/openapi.json',
  production: false, // never served by a deployed Worker
  meta: { title: 'Athena Tenant API', description: '...', version: '0.1.0' },
  ui: { swagger: { route: '/docs' }, scalar: false },
},
```

Each route declares its contract next to the handler:

```ts
import { defineHandler, defineRouteMeta } from 'nitro'

defineRouteMeta({
  openAPI: {
    tags: ['system'],
    summary: 'Health check',
    description: 'Liveness probe for the tenant service.',
    operationId: 'getTenantHealth',
    responses: { '200': { description: 'Service is healthy' } },
  },
})

export default defineHandler(() => createHealthResponse('tenant'))
```

Adding a new route file automatically adds it to the generated spec. There is **no separate spec
file** to edit; route metadata is optional but recommended for readable summaries, tags and
operation IDs.

## 4. Import into other tools

```bash
curl http://localhost:3001/openapi.json > gateway.openapi.json
```

Works with Swagger UI, Scalar, Postman, Insomnia, VS Code REST Client and SDK generators.

> `/openapi.json` and `/docs` exist only under `nitro dev`. With `production: false`, the production
> build does not include them, so a deployed Worker returns `404` for both; the deploy smoke test
> asserts this. Export specs from a local dev server (or a CI dev run) when another tool needs them.

## 5. What is intentionally missing

- `gateway`, `authorization` and `audit` only answer health and metadata. School structure, learners, attendance,
  assessment, fees, admissions, schedule and announcements are all in `academic`.
- No authentication on `/docs` or `/openapi.json` in local development; they do not exist in
  production. Internal `/internal/**` routes require `x-athena-internal-token` even locally, so
  "Try it out" calls against them need the header from your local `.env`
  (see [ADR-0013](../../adr/0013-internal-service-authentication.md)).
- Public API versioning, errors, pagination and auth are specified in
  [API & event contracts](api-and-event-contracts.md).
