# Athena Engineering Rules

These rules are mandatory for all code in this repository. They are also reflected in
`docs/03-data/drizzle-and-migrations.md` and `docs/01-architecture/monorepo-and-tooling.md`.

## Drizzle schema

1. **Enums for every option-like value.** Never use `text` for status, role, type, state or any
   column with a fixed set of options. Define a PostgreSQL enum with `snakeCase.schema(...).enum(...)`
   and use it as the column type.
2. **Schema files are split by entity.** Use:
   ```text
   packages/database/src/schema/<schema>/<entity>.ts
   ```
   Related tables may share a file (for example `tenants.ts` holds `tenants` + `domains`;
   `users.ts` holds `users` + `memberships`; `sessions.ts` holds `sessions`).
3. **Use the schema casing convention.** `snakeCase.schema('tenant')` / `snakeCase.schema('identity')`;
   write `t.uuid()`, `t.text()`, `t.timestamp()` without repeating snake_case names.
4. **Primary keys**: `uuid` with database default `uuidv7()` (PostgreSQL 18+).
5. **Never put a UUID default on a foreign key.** Only primary keys get `uuidv7()`. FKs must be
   explicit values; otherwise a random unrelated UUID is inserted.
6. **Relations are defined once** in `packages/database/src/relations.ts` using `defineRelations`.

## Queries

1. **No database queries in `server/api/**` or route handlers.** Routes may call `getDatabase(event)`
   and query functions; they must not contain `db.query`, `db.select`, `db.insert`, `db.update`,
   `db.delete` or SQL.
2. **Every query lives in a query module:**
   ```text
   services/<service>/src/queries/<schema>/<entity>.ts
   ```
   Examples: `queries/tenant/tenants.ts`, `queries/identity/users.ts`,
   `queries/identity/sessions.ts`.
3. **Always read with the Drizzle v1 relational query API.** Every read uses
   `db.query.<entity>.findFirst/findMany` with the v1 object syntax: object `where` filters
   (including operators such as `{ usedAt: { isNull: true }, expiresAt: { gt: now } }`),
   `with` for related rows, `columns` for projections and object `orderBy`:
   ```ts
   const result = await db.query.users.findMany({
     where: { status: "active" },
     columns: { id: true, email: true },
     with: { memberships: true },
     orderBy: { createdAt: "desc" },
   });
   ```
   Never use the legacy callback `where: (t, { eq }) => …` form. Use `db.select` / joins only when the
   relational API cannot express the work: aggregates, reporting, CTEs, window functions or unusual
   projections. Use `db.$count(table, filter)` for counts. Writes use `insert` / `update` / `delete`
   with `.returning()` when the caller needs the row; use `onConflictDoUpdate` for upserts.
4. Query functions accept `db: DbClient` (a `Database` or a `DatabaseTransaction`) and return typed
   domain-facing results; keep H3/HTTP concerns in the route.
5. Add a relation instead of repeating joins for the same entity graph.
6. **Multi-step writes run in one transaction.** Tenant-scoped work runs inside
   `withTenant(db, tenantId, tx => …)`, which sets `app.tenant_id` for row-level security.
7. **Single-use records are consumed atomically.** Conditional `update … where used_at is null …
   returning` decides who wins; never "read, check, then update".

## Service security

1. Every `/internal/**` route is protected by the internal-auth middleware: callers send
   `x-athena-internal-token` (`INTERNAL_TOKEN_HEADER`). Use `callService` (portal) or the service
   helpers; never call another service with a bare `fetch`.
2. Service Workers keep `"workers_dev": false`; only the portal and gateway are public. OpenAPI and
   Swagger UI are development-only.
3. Links in emails are built from the resolved tenant domain, never from `Host` /
   `X-Forwarded-Host` headers. The identity service verifies the link host belongs to the tenant.
4. Auth endpoints in the portal go through `enforceRateLimit`.

## Runtime environment

1. Application runtime code uses `useRuntimeConfig(event)`, not `process.env`.
2. `process.env` is allowed only in CLI/build tooling: Drizzle Kit config, seed/doctor scripts,
   pre-start validation scripts.
3. Required environment values must fail build or start when missing.

## Seed data

Do not use generic placeholder names such as `acme`. The demo tenant is **Akoma Learning Centre**
(`akoma`), `akoma.localhost`, `admin@akoma.localhost`.

## Zod schemas

1. **All Zod schemas live in the contracts package**, never in routes, services or components:
   ```text
   packages/contracts/src/schemas/<domain>/<entity>.ts
   ```
   Examples: `identity/auth.ts`, `identity/session.ts`, `notification/mail.ts`,
   `tenant/tenants.ts`, `portal/context.ts`.
2. Group schemas by domain and entity. Export inferred types from the same file.
   Re-export everything from `schemas/index.ts` and `contracts/src/index.ts`.
3. Internal service request variants belong beside their public schema, for example
   `signupWithTenantRequestSchema`. Routes import the variant; they do not call `.extend()`.
4. **Validate every request input with H3's validated readers.** Never call `readBody`,
   `getQuery` or `getRouterParam` and parse by hand:
   - Body: `await readValidatedBody(event, schema.parse)` — always, for every route with a body.
   - Query string: `await getValidatedQuery(event, schema.parse)`.
   - Route params: `await getValidatedRouterParams(event, schema.parse)`.
5. **`parse` vs `safeParse`:**
   - `parse` throws `ZodError`. Use it in H3 route handlers through the validated readers above;
     H3 converts the failure into a 400 response.
   - `safeParse` returns `{ success, data | error }`. Use it when the caller must branch on the
     outcome, build a custom error shape, or inspect issues without throwing.
   - Never use `safeParse` and then ignore `success`.

## Nuxt UI and Vue

1. **Always use Nuxt UI components** (`UButton`, `UForm`, `UFormField`, `UInput`, `UAlert`,
   `USkeleton`, `UContainer`, `USelect`, `USwitch`, `USeparator`, `UIcon`, `ULink`, …).
   Create a custom component only when Nuxt UI has no equivalent.
2. **Pages are thin.** Set `pageTitle`, `pageDescription`, `pageWidth` and `middleware` with
   `definePageMeta()`; the layout renders the page frame and heading. Do not wrap every page in a
   custom `AppPage` component.
3. **Respect Nuxt component auto-import names.** A file at
   `app/components/auth/loginForm.vue` is used as `<AuthLoginForm>`, not `<LoginForm>`. Keep components
   grouped by domain and use the generated namespaced name.
4. **Use `v-for` whenever markup repeats the same structure.** Do not copy-paste the same block with
   different data.
5. **Props** use reactive destructuring:
   ```ts
   const { title, description } = defineProps<{ title: string; description?: string }>();
   ```
6. **Emits** are type-based: `defineEmits<{ saved: [] }>()`.
7. **Icons display their own colour.** Use `<UIcon class="size-5 text-primary" />`; never wrap an icon
   in a coloured or bordered container.
8. **No unnecessary visual noise.** Avoid cards inside cards, deep tag nesting, stacked shadows and
   decorative containers. Prefer spacing, typography and a single border where separation is needed.
9. **Type every ref**: `ref<string>("")`, `ref<boolean>(false)`, `computed<boolean>(...)`.
10. **Do not block navigation on data.** Use `useFetch(..., { lazy: true })` for page data and render a
    `USkeleton` while loading. Use `<NuxtLoadingIndicator />` for route-level feedback.
    Cache slow host-to-tenant lookups instead of repeating them on every navigation.

## i18n

1. Supported locales are **English (`en`), French (`fr`) and Spanish (`es`)**.
2. `apps/portal/i18n/locales/en.json` is the **only authored locale**.
   `fr.json` and `es.json` are generated by `pnpm i18n:sync`; never hand-edit them.
3. Translation calls go through `translation-service` (Azure Translator), never directly from the
   portal or another worker. Start it before running `pnpm i18n:sync`.
4. Add or change English keys, then run `pnpm i18n:sync` with `translation-service` running. Commit
   the generated locale files and `i18n/translation-cache.json`.
5. `pnpm i18n:check` fails when generated locales are missing or stale. CI and the portal build run
   it; do not bypass it.
6. Every user-visible string comes from `useI18n()` / `$t`; do not hardcode English labels in
   templates.
7. Nuxt UI follows the active locale automatically (`UApp` + `@nuxtjs/i18n`). Nuxt UI component
   strings are not duplicated in the application locale files.

## Lint and formatting

1. ESLint + `@antfu/eslint-config` is mandatory for the whole repository.
2. Root config: `eslint.config.mjs`; Nuxt config: `apps/portal/eslint.config.mjs`.
3. Run `pnpm lint` before handing work over. Use `pnpm lint:fix` for auto-fixable issues.
4. Do not hand-format around ESLint; fix the source.

## Tests

Tests live in `test/` directories, never beside source files.
