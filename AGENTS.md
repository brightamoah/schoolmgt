# Athena Engineering Rules

These rules are mandatory for all code in this repository. They are also reflected in
`docs/architecture/data/drizzle-and-migrations.md` and `docs/architecture/system/monorepo-and-tooling.md`.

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

## Files

1. Files live in a **private** R2 bucket, never in PostgreSQL, a cookie or a JSON response. The database
   stores an `r2://files/…` reference, and that reference never reaches the browser.
2. Buckets never get a public address. Serve files through a portal route that checks access first.
3. Object keys start with `tenants/<tenant id>/`, and the owning service checks that prefix on every read.
4. Trust the file's bytes, not its name or declared type. Refuse SVG and enforce a size limit before
   reading the body. (Binary bodies are the one exception to `readValidatedBody`.)

## Runtime environment

1. Application runtime code uses `useRuntimeConfig()` (no event), not `process.env`.
2. `process.env` is allowed only in CLI/build tooling: Drizzle Kit config, seed/doctor scripts,
   pre-start validation scripts.
3. Required environment values must fail build or start when missing.

## Server framework: Nitro v3, h3 v2 and Nuxt 5 behaviour

1. **Import explicitly.** Services: `defineHandler`, `defineMiddleware`, `definePlugin`, `HTTPError` and
   `defineRouteMeta` from `nitro`, request helpers from `nitro/h3`, `useRuntimeConfig` from
   `nitro/runtime-config`, `useKV` from `nitro/kv` (never deprecated `useStorage` / `nitro/storage`).
   Portal server code: everything from `nuxt/server`, `defineRouteMeta` (and middleware/error helpers)
   from `nitro`, `useKV` from `nitro/kv`, and `getValidatedRouterParams` from `nitro/h3`. Never
   import from `nitropack` or `h3`. Every portal API route in `apps/portal/server/api/**` declares
   `defineRouteMeta({ openAPI: { tags: ["..."], summary: "..." } })` so `/docs` stays grouped.
2. **Errors have `status` and `statusText`**, never `statusCode` / `statusMessage`: `statusText` is the
   `UPPER_SNAKE` code, `message` the plain sentence, `data.params` the facts.
3. Use the web request: `event.req.method`, `event.url.pathname`, `event.res.status`, `event.res.headers`.
   Cloudflare bindings come from `getBindings(event)` (services) or `getCloudflareEnv(event)` (portal).
4. Code that runs before or after every route is middleware, `(event, next)`, run in file name order.
5. Keep `"nitro": "latest"` and `compatibilityDate: "latest"`; `pnpm-lock.yaml` fixes the exact version.
6. **Never pass `cache` to `useFetch` / `$fetch`.** Cloudflare Workers refuses `cache: "default"`, and it only
   fails in production.
7. **`pnpm dev` runs in Node** (`devServer.runner: "node-worker"`), so requests share one database pool;
   deployed code runs on Workers, where **nothing opened by one request may be reused by another**. Get the
   database from `getDatabase(event)` only. In the portal, bindings come from `getCloudflareEnv(event)` only:
   while a page renders, its API calls are new requests that find the bindings in `event.context`. A service with an R2 bucket adds `src/dev/bindings.ts`,
   which uses `@athena/platform/dev`. Never load Wrangler in the service itself: it blocks every request.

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
4. **Validate every request input with H3's validated readers** (imports: "Server framework" below). Never call `readBody`,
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
6. **Schemas are compiled.** `contracts/src/index.ts` starts with `import "zod/compile"`; keep it first. It
   speeds up Node and the browser. Workers cannot compile while handling a request, so a schema that
   checks a long list is wrapped in `compiled()` (`common.ts`), as its last step. Refinements and transforms
   may run twice on wrong input, so they must not have side effects.

## Nuxt UI and Vue

1. **Always use Nuxt UI components.** Reach for the Nuxt UI component first — form controls
   (`UForm`, `UFormField`, `UInput`, `USelectMenu`, `URadioGroup`, `USwitch`), feedback (`UAlert`,
   `UToast` via `useToast()`, `USkeleton`, `UProgress`), layout (`UDashboardGroup`,
   `UDashboardSidebar`, `UDashboardPanel`, `UDashboardNavbar`, `UPageHero`, `UPageSection`,
   `UPageGrid`, `UPageCard`, `UPageCTA`, `UMarquee`) and navigation (`UHeader`, `UNavigationMenu`,
   `UDropdownMenu`, `ULink`). Write a custom component **only when Nuxt UI has nothing for the use
   case**, and note why at the top of the file (for example `FormPasswordInput`, which adds a
   visibility toggle to `UInput`).
   **Use `USelectMenu`, never `USelect`,** for every dropdown, so people can search the options.
   Bind the primitive value with `value-key="value"` on `{ label, value }` items, type item lists
   as `SelectMenuItem[]`, and add `virtualize` for long lists such as time zones or currencies.
2. **Pages are thin.** Set `pageTitle`, `pageDescription`, `pageWidth` and `middleware` with
   `definePageMeta()`; the layout renders the page frame, and the header bar shows the title. Never
   repeat the page title in the page itself, and do not wrap pages in a custom `AppPage` component.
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
7. **Never put an icon on a background.** Icons show their own colour:
   `<UIcon name="…" class="size-5 text-primary" />`. Never wrap an icon in a filled, tinted,
   rounded or bordered box, circle or "icon chip", and do not use components that do so (for
   example `UEmpty`'s `icon` avatar) — use `AuthResult` or a bare `UIcon` instead. Empty states use
   `<AppEmpty icon title description>` and file pickers `<FormFileDropzone>`.
8. **No unnecessary visual noise.** Avoid cards inside cards, deep tag nesting, stacked shadows and
   decorative containers. Prefer spacing, typography and a single border where separation is needed.
9. **Type every ref**: `ref<string>("")`, `ref<boolean>(false)`, `computed<boolean>(...)`.
10. **Do not block navigation on data.** Use `useFetch(..., { lazy: true })` for page data and render a
    `USkeleton` while loading. Use `<NuxtLoadingIndicator />` for route-level feedback.
    Cache slow host-to-tenant lookups instead of repeating them on every navigation.
11. **Design for a modern, friendly product.** Use the brand tokens in `app/assets/css/main.css`
    (`primary` = `brand`, Inter type, `--ui-radius`), generous spacing, clear hierarchy and
    helpful empty, loading and success states. Signed-in pages use the `dashboard` layout
    (`definePageMeta({ layout: "dashboard" })`); auth pages use `auth`; public pages use `default`.
12. **Animate smoothly and sparingly.**
    - Use `v-auto-animate` on any container whose children appear, disappear or reorder (alerts,
      form states, lists, grids).
    - Use `v-reveal` (`app/plugins/reveal.ts`) for SSR-safe scroll-triggered reveals on below-the-fold
      sections and grids; stagger siblings with modest millisecond delays.
    - Use the `animate-rise` / `animate-fade` / `animate-pop` utilities for above-the-fold entrance
      motion, staggered with `style="--delay: n"`; use `surface hover-lift` for interactive cards.
    - Route changes use the `page` / `layout` transitions configured in `nuxt.config.ts` (or a
      dedicated scoped transition such as `auth-swap` for tab-like auth flows).
    - Keep motion under ~450 ms (~700 ms max for SVG ink-stroke draws), never animate
      layout-critical content in a loop, and respect `prefers-reduced-motion` (handled in `main.css`
      and `reveal.ts`).
13. **Toasts are written by the server, with a title and a short description.** Every changing route
    answers with a `toast` (`server/middleware/00.answers.ts`), taken from `toasts.done.<audit action>` in
    `en.json`; a route with several outcomes picks one with `setToast(event, variant)`. Show it with
    `useApiAction().run()` or `useServerToast().showResult()`; never call `useToast()` in a page or
    component. Only things that never reach the server (copying, device preferences) use `show()` with
    their own title and description. Keep a form's errors next to it as a `UAlert`.
    **Everything that deletes or removes uses `color="error"`**: buttons, menu items and
    `useConfirm()` with `type: "delete"`. The toast after a successful delete is not red: red toasts
    mean something failed.
14. **Premium, not decorative.** No gradients, glow or grid backdrops, floating blobs, blur-in
    animations, spotlight cards or italic accent text. Depth comes from the `surface` class
    (hairline border + layered shadow), the inset dashboard panel and the `panel-ink` feature panels;
    emphasis comes from weight, size and solid brand colour. Inter only; headings are `font-semibold
    tracking-tight`.
15. **All settings live under `/settings`.** `pages/settings.vue` renders route-based tabs
    (`UNavigationMenu` with `highlight`, from `settingsLinks` in `usePortalNavigation`); each tab is
    a child page in `pages/settings/`. Group related settings into a tab instead of adding a new
    page, and guard admin-only tabs with `middleware: ["auth", "admin"]` as well as on the server.
    Each section is a `UPageCard variant="naked"` header (title, description, action) above a
    `UPageCard variant="subtle"` body.
16. **Always use Nuxt UI semantic colour tokens.** Text: `text-default`, `text-muted`, `text-dimmed`,
    `text-toned`, `text-highlighted`, `text-inverted`. Backgrounds: `bg-default`, `bg-muted`,
    `bg-elevated`, `bg-accented`, `bg-inverted`. Borders and rings: `border-default`, `border-muted`,
    `border-accented`, `divide-default`, `ring-default`. Colour aliases: `text-primary`, `bg-primary`,
    `text-error`, `text-success`, `text-warning`, `text-info`, `text-neutral` (and their `bg-` /
    `border-` / `ring-` forms). Never hard-code Tailwind palette classes such as `text-stone-200`,
    `bg-neutral-900`, `text-white`, `border-gray-200` or `text-brand-600` in templates. Custom tokens
    are allowed only where Nuxt UI has no equivalent (for example light-on-dark content inside the
    `panel-ink` panels): define them once in `app/assets/css/main.css` as CSS variables plus
    semantically named utilities (`text-ink-highlighted`, `text-ink-muted`, `border-ink-default`, …)
    and use those.

17. **Dates, colours and charts use Nuxt UI too.** Dates go through `<FormDatePicker>` (a thin
    `UInputDate` + `UCalendar` adapter for ISO `YYYY-MM-DD` strings), never `<input type="date">`;
    colours use `UColorPicker`; charts use `UChart` (`line`, `area`) and, for bars, `<ChartBars>`, which keeps the name under every bar, with theme
    colours (`primary`, `success`, `warning`, `error`, `info`) or the default `--ui-chart-*`
    series colours. A chart beside another card goes in `<ChartFill v-slot="{ height }">`, so it fills
    the card, and such grids start with `grid-cols-1`, or they grow wider than a phone. Shares of a whole use `<ChartShare>` (never a bare donut): a `donut` when the total matters, a
    `pie` otherwise, always with names, values and percentages. A part of a chart opens what is behind it wherever
    that can be listed, and the list adds up to the value shown. Never native `<input>`, `<button>`, `<select>` or `<textarea>`.
    **Dates on screen are day first, `26/12/2026`**, always through `formatDay`, `formatDayShort`,
    `formatDate` or `formatDateTime` (`shared/utils/dates.ts`). Exported files keep `2026-12-26`, which
    every spreadsheet reads the same way.
18. **Load a page's data in as few requests as possible.** A page that shows several sections
    (the dashboard is the model) gets one portal endpoint that fans out to the services in
    parallel, server-side, and each service answers with one transaction. Widgets read the shared
    result (`provideDashboard()` / `useDashboard()`) instead of fetching on their own, so the
    page renders in one step. A failing service blanks only its own section.
19. **Navigation follows setup and data flow:** Overview → School setup (Academics, People) →
    Admissions and Learners → Teaching (Attendance, Assessment) → Finance (Fees) → Administration
    (Settings). Add new modules to the group whose data they depend on. Guardians and learners see
    only the Family page.

20. **Lists people arrange use `<FormSortableList>`** with a `<FormDragHandle>` in every entry, so they
    work with a mouse, touch and the arrow keys. Only add it where the order is saved. It animates its
    own entries, so do not put `v-auto-animate` on it.
21. **Page data must survive a refresh.** The header's refresh button reloads every `useFetch` of the
    page. A form that resets when its data reloads calls `useUnsavedChanges(() => changed)`, so
    people are asked before their typing is lost.
22. **New pages go in `usePortalNavigation`.** The sidebar and the page search (Ctrl+K) both read it.
    Pages only for signed-out people use `middleware: "guest"`.
23. **Mark required fields, never optional ones.** Set `required` on the `UFormField`; it shows the red
    asterisk. Do not add "optional" hints or labels.
24. **Printed documents** (invoices) use the `document` layout and the `light` class, so paper stays white in
    dark mode. Learner photos are shown with `<LearnersAvatar>`, never a bare `UAvatar`.
25. **The schedule has its own colours.** `subjectTone()` and `activityCategoryUi` in
    `app/utils/schedule.ts` set `--tone`; use it through `bg-tone`, `text-tone` (icons) and
    `text-tone-strong` (words), always with the name beside the colour. Do not use tones elsewhere. A subject's colour comes
    from its id (`generateColor()`): `bg-tone-solid` with `text-ink-highlighted`. Times use `<FormTimePicker>`.
26. **Important actions ask first.** Every edit calls `useConfirmSave()` before its request
    (`if (item && !(await confirmSave(item.name))) return;`). Deleting, publishing, closing, payments and
    anything hard to undo use `useConfirm()` with the matching `type` (`confirm`, `delete`, `warning`,
    `info`, `success`), and `details` for facts worth checking such as an amount. Creating something new
    needs no confirmation, and neither does a form that already asks for a reason. Never use
    `window.confirm` or build another dialog.
27. **Optimistic where it is safe.** Removing an entry, switching a status or moving something uses
    `useOptimistic()`: it shows the change at once and undoes it if saving fails. Never for money, marks,
    registers or enrolment, which wait for the server.
28. **Every input has a short placeholder**: an example ("e.g. Basic 4 Gold") or a few words on what to
    write, from `placeholders.*` in `en.json`. Select menus that can be empty say "Choose an option". A
    placeholder never replaces the label.
29. **One clear hierarchy per page.** The header bar holds the page's `h1` from `pageTitle`
    (`pageDescription` is only for search engines and link previews); a page with its own `h1` (a
    learner's name) sets `pageHeading: false`. Below it: section headings (`UPageCard variant="naked"`), card titles
    (`type-card-title`), then group headings in forms (`text-base font-semibold`). One solid primary button
    per section; supporting facts are `text-sm text-muted`.
30. **Every table is `<AppDataTable>`** (a `UTable` with one look, sorting and pages), with typed
    `TableColumn<T>[]` columns. Headers use `createSortableHeader(label, UButton, { size: "sm" })`, row menus
    `createActionsColumn(label, row => items)`, simple cells `h()` and richer ones slots. Lists that
    can grow use `usePagedList()`: 200 rows per request, 20 per page, the next 200 loaded ahead, and search and
    sorting in the browser. Pass its `rows`, `total`, `page`, `sorting` and `updating` with `loaded`, use its
    `header()`, and give `searchIn` the same fields as the server's search. Only endless logs (audit) ask for one
    page at a time, with `total` and plain text headers. A computed column needs `accessorFn` to be sortable.
    Printed documents and the timetable grid are the only plain `<table>`s.
31. **Data that fails to load shows `<AppLoadError :title :error @retry>`**, never a red alert.
    **Page data uses `useCachedFetch(url, { key, query })`**, never a bare `useFetch` (printed pages are the exception).
    Put every filter in the key: a filter used before shows its data at once, a new one leaves `data` empty, so
    `status === "pending" && !data` shows a skeleton and never the previous filter's rows. `keepWithin` keeps the
    rows of one list while people page or search. The same data has the same key and the same query everywhere
    (`academic-years-<school>`, `fees-account-<learner>`, …). After a save, related data other pages keep is
    loaded again in the background; a new area of `/api` goes in `ALSO_CHANGES` (`app/utils/relatedData.ts`).
    Never clear or refresh other pages' data by hand. Class filters start with "All classes" where the page can
    show several.
    **A form fills itself when it opens** with `watch(open, …, { immediate: true })`: a form created already open
    otherwise shows its default values.
32. **Say why something was refused, in plain words.** A service answers with
    `conflict(code, message, params)`; `apiErrors.<CODE>` in `en.json` uses the params (`{name}`,
    `{start}`, `{uses}`). A delete that other records block answers `IN_USE` with what uses it
    (`recordInUse()`, words in `recordUses`). Never let a foreign key error reach people as "something
    went wrong".
33. **In a `useCachedFetch` or `useFetch` query, wrap reactive values in `computed()`.** A plain getter inside `query` is sent
    as `undefined`.
34. **Keep overviews short.** Show a list item's key facts, and open the rest in a `USlideover` or `UModal`
    (`AssessmentSchemeCard` is the model).
35. **Terms have a vacation between them.** Each break has its own length, counted in school days
    (`breakLength()`), and is never stored: it is worked out from the dates, and choosing one moves the next start
    (`startAfterBreak()`). Plan with `planPeriods()`; terms without a break need the administrator's explicit choice
    (`usePeriodBreaks().confirmNoBreak`).
36. **Lists people fill in are added many at a time.** Subjects, classes and similar use `<FormBatchModal>`: the
    route takes `items` (`newItemsSchema`), saves all or none, names used codes with `assertCodesFree()` and
    calls `announceCreated()`. Editing stays one at a time.

37. **A row opens its item.** Give `<AppDataTable>` `@select` (or `:on-select` when only some people may) and
    open the details, or the form when there are none. Links and buttons in the row keep working.
38. **Whatever is issued to one can be issued to many.** Choose people with `<LearnersAudiencePicker>` or with
    `createSelectColumn()` and `<AppSelectionBar>`, and show who and how much before saving. Money goes through
    one bulk route in one transaction; anything else may use `useBulkRun()`, which lists what was refused.
    Nobody waits for emails: sending many is one request that answers with `invited`/`refused` or counts, and the queue
    does the rest.
39. **Long forms keep a draft.** `<FormBatchModal>` and forms that collect several changes use `useDraft()`
    and call its `clear()` after saving. Never put passwords, health notes or codes in a draft.

40. **Nobody types what can be chosen.** Countries use `<FormCountrySelect>`, currencies `<FormCurrencySelect>` (both with
    flags; never flag emoji, which Windows does not show). A field with usual answers that also accepts others
    (department, room, award, exam, region, language) uses `<FormSuggestInput>`, or `type: "suggest"` in a
    `<FormBatchModal>`, with what the school typed before first (`mergeSuggestions()`). The lists are in
    `app/utils/places.ts` and `useOptionWords()`; the Excel files use the same ones.

41. **Phones get their own layout, desktop stays as it is.** Decide with `useScreen()` or Tailwind breakpoints.
    `<AppDataTable>` turns rows into cards by itself; long tab rows use `<AppPageTabs>` or `<AppSectionSelect>`.
    Labels stay short enough for one line at 360 px, and touch targets are at least 36 px.
42. **Mail goes through the queue.** Portal code uses `sendNotices()` for families (`server/utils/notices.ts`) or
    `queueMail()`; identity uses `sendAuthMail()`. Only call `mail/send` when somebody waits for the mail server's
    answer. An email about a school carries that school's name (`institution.name`), not the organisation's; only account mail
    (passwords, verification) uses the organisation. Addresses stay on the server. Say that emails are on their way, never that they arrived.
    An invoice is drawn by `invoiceSheet.vue` on screen and by `services/notification/src/utils/pdf/invoice.ts` in
    emails, a receipt by `receipt.vue` and `pdf/receipt.ts`: change both together. Emails greet first (`greetingHtml()`), then say why they were sent, then give a short
    summary; full details belong in the attached document. Fonts are `FONT` in `emailLayout.ts`. Invoice and receipt numbers only come from `takeNumbers()`.
43. **Scripts and connections to other addresses need the content security policy**
    (`server/utils/contentSecurity.ts`). Never add `'unsafe-inline'` to `script-src`.
44. **PDFs and printing use `<AppPdfActions>`**, never `window.print()`. Design the document in HTML; no gradients,
    shadows or rotated elements, which the PDF does not draw.
45. **People in a select show their picture or initials**: `avatar: personAvatar(id, name, photo?)` on the item and
    `:avatar="chosenAvatar(items, value)"` on the `USelectMenu`.
46. **Always follow user and school theme preferences.** Never hardcode styles that bypass user
    preferences (corner style `--ui-radius`, colour mode, primary/neutral palette). Use Tailwind's
    `--ui-radius`-backed scale (`rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-2xl`)
    for buttons, toolbars, nav rails, badges, inputs, and cards — never `rounded-full` or literal
    pixel/rem `border-radius` values on non-circular UI elements (reserve `rounded-full` strictly for
    true circles such as status dots, avatars, and colour swatches).

## Offline first

The decision and its reasons are in `docs/adr/0014-offline-first.md`. The shared parts (device database, queue, sync) are
stage 1 of `docs/plans/roadmap/feature-roadmap.md`. Registers, marks, learners and payments use them; how is in `docs/guides/code-guide.md`, section 6r.

1. **Every feature works offline unless there is a written reason.** Say in its design which group it is in: works offline,
   prepared offline and completed when connected, or needs internet.
2. **A change can arrive late and twice.** New routes that change data accept an ID made on the device (UUIDv7) and apply it
   once, in the same transaction as the change. Edits send the version they started from.
3. **The server checks everything again** when a change arrives: permission, module, closed periods, rules.
4. **Never overwrite silently.** The same field changed twice is shown to a person who chooses.
5. **Honest words:** "Saved on this device" until the server has answered, never "Saved". This goes for money, marks,
   registers and enrolment too.
6. **Only what the user may see is kept on a device.** Salaries, health, support plans and safeguarding only on devices an
   administrator approved. Never passwords, codes or tokens.
7. **Final numbers come from the server** (`takeNumbers()`); an offline record shows a temporary reference.
8. **Only `app/lib/device/` knows how a device stores things.** `indexedDbStore.ts` is the only file that imports Dexie, and
   `openStore.ts` the only one that chooses a store. Pages use `useOffline()`. Another store has to pass `test/device/storeContract.ts`.
9. **A page that opens offline** is added to `opensOffline()` (`app/utils/appFiles.ts`), to `STARTS` in `modules/offlineFiles.ts` and to
   the icon scan in `nuxt.config.ts`; its reads go in `KEPT_PATHS` (`app/lib/device/answers.ts`), with every filter written out.
10. **Changes that need no joining use `useSaveRequest()`** with an action from `REQUEST_ACTIONS`; `needs` holds one back until others arrived.
    Run `pnpm test:offline` after changing anything offline, and add a journey to `apps/portal/test/offline/run.mjs` for a new kind.

## Hand-drawn illustrations and doodles

1. **Location and naming.** All custom inline SVG illustrations and doodles live in
   `apps/portal/app/components/doodle/` with `camelCase` filenames (auto-imported as
   `<Doodle…>`, for example `<DoodleAuthScene>`, `<DoodleCampusSketch>`, `<DoodleEditorialScene>`,
   `<DoodleUnderline>`, `<DoodleSpark>`). Include a 1-line comment at the top of `<script lang="ts" setup>`
   noting why the custom component exists (Nuxt UI has no hand-drawn illustration library).
2. **Organic ink-line style.** Use `fill="none"`, `stroke-linecap="round"`, `stroke-linejoin="round"`,
   and slightly imperfect Bézier linework. Color strokes with `currentColor` for primary ink and
   `var(--ui-primary)` (or `var(--ink-accent)` inside dark `.panel-ink` panels) for accents.
   Never use gradients, drop-shadow/glow filters, blobs, or multi-colour cartoon fills.
3. **Accessibility and pointer handling.** Every decorative doodle SVG must carry
   `aria-hidden="true"`, `pointer-events-none`, and `select-none`. Keep SVG markup free of
   interactive handlers or essential text (any meaning must also be communicated in translated HTML copy).
4. **Ink-stroke animations.** Use `pathLength="1"` and `class="doodle-stroke"` on key drawn paths,
   with staggered `--stroke-delay` values so illustrations sketch in smoothly inside `.doodle-draw` or
   `v-reveal` containers. All stroke animations must resolve to visible static strokes under
   `prefers-reduced-motion: reduce`.
5. **Scale and restraint.** Size scene illustrations generously (`~180px–560px` wide) so they
   genuinely balance editorial space on auth, onboarding, admissions, programmes, help, about,
   legal, error, and dashboard pages — never as tiny cramped stickers. Never wrap a `<UIcon>` inside
   a doodle, box, or tinted circle.

## i18n

1. Supported locales are **English (`en`), French (`fr`) and Spanish (`es`)**.
2. `apps/portal/i18n/locales/en.json` is the **only authored locale**.
   `fr.json` and `es.json` are generated by `pnpm i18n:sync`; never hand-edit them.
3. Translation calls go through `translation-service` (DeepL), never directly from the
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

## Documentation

1. **One kind of content per folder in `docs/`:** `plans/` (what we will build and its status),
   `architecture/` (how it is designed), `adr/` (why), `guides/` (how to do something), `testing/`
   (how to check it), `operations/` (running production). Never mix plans with testing or guides.
2. Only `docs/plans/delivery/` records progress. Update `action-checklist.md` when an action changes.
3. A new feature updates the code guide and gets steps in `docs/testing/end-to-end-testing.md`.
4. Write "section" in plain words — never use the section symbol (`U+00A7`) in docs, code, or UI.

## Permissions

1. Permissions live in `packages/contracts/src/schemas/identity/permissions.ts`. Roles are data that
   each school can change, so **check permissions, never role names**.
2. Every portal route calls `requirePermission`; pages set `permission` in `definePageMeta`. A person may have a role in
   some of their schools only: check the permission first, then `requireInstitution()`, and read other permissions from
   `session.user.permissions` after that. In the app use `can()`, which answers for the chosen school.
3. Families are the exception: their access is the link on the guardian or learner record, checked in
   `services/academic/src/utils/family.ts`.
4. **Every portal route that changes data is recorded in the audit log.** Add its key to
   `auditActionSchema` (or, with a reason, to `auditSkipped`) in
   `packages/contracts/src/schemas/audit/events.ts`, a label under `audit.actions` in `en.json`,
   and its toast under `toasts.done`; `apps/portal/test/audit.test.ts` fails otherwise. Never put
   passwords, codes or tokens in an event.
5. **The owner console is separate from every school.** Its routes live under `/api/platform` and call
   `requireOperator` in identity; its tables (schema `platform`) are read and written only inside
   `withConsole(db, tx => …)`. A school's account, role or page never leads there.
6. **People belong to schools.** Only tenant administrators have every school of a tenant. A table with `institution_id` gets
   `schoolScopePolicy()`, one with `learner_id` `learnerScopePolicy()`, beside `tenantIsolationPolicy`; a portal route that takes
   a school calls `requireInstitution()`; what all schools share (organisation, email, roles, audit log) also calls
   `requireEverySchool()`, and `canEverywhere()` or `everySchool: true` in the app. The school people work on is chosen in the
   header (`<AppSchoolMenu>`) and read with `useCurrentInstitution()`; pages never add a switcher.

## Tests

Tests live in `test/` directories, never beside source files.
