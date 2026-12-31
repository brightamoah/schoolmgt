# Frontend Architecture

> **Status:** Accepted · **Owner:** Frontend Guild · **Version:** 2.0
>
> Four Nuxt applications (4.7 with Nuxt 5 behaviour) on Cloudflare Workers, one design system, one BFF contract. The browser
> never holds an access token and never talks to a domain service directly.

## 1. Applications

| App            | Audience                                            | Rendering             | Key surfaces                                                         |
| -------------- | --------------------------------------------------- | --------------------- | -------------------------------------------------------------------- |
| `apps/portal`  | Public, prospective families, staff entry           | SSR + cache + islands | Programme discovery, application start, login, help                  |
| `apps/admin`   | Institution administrators, registrars, finance, HR | SSR (private)         | Configuration, admissions, enrolment, billing, reports, settings     |
| `apps/parent`  | Guardians                                           | SSR + PWA             | Children, attendance, results, invoices, payments, messages, consent |
| `apps/student` | Learners (age-appropriate)                          | SSR + PWA             | Timetable, assignments, resources, results, messages                 |

Shared: `packages/ui` (design system), `packages/contracts` (Zod DTOs), `packages/platform`
(telemetry, error types).

## 2. Topology

```mermaid
flowchart LR
  B[Browser / PWA] -->|HTTPS| E[Cloudflare edge<br/>CDN · WAF · Turnstile]
  E --> A[Nuxt app Worker<br/>SSR + BFF]
  A -->|session cookie| I[identity-service]
  A -->|service binding| S[domain services]
  A -->|signed URL| R2[R2]
  A -->|SSE/WebSocket| DO[Durable Object]
  B -. no direct access .-> S
```

- Nuxt runs on Cloudflare Workers (Nitro `cloudflare-module` preset).
- The BFF is the **only** backend the browser calls.
- Static assets are immutable and cached at the edge.
- Private responses are `Cache-Control: private, no-store`.
- Public catalogue pages can be cached with tenant-aware cache keys and tags.

## 3. Authentication and session

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as Nuxt BFF
  participant T as tenant-service
  participant I as identity-service
  participant P as Postgres

  U->>A: POST /api/auth/login (host = tenant domain)
  A->>T: resolve host → tenant
  A->>I: email + password + tenant_id
  I->>P: user + active membership
  I-->>A: session_id + expiry
  A-->>U: encrypted host-only session cookie
  U->>A: request + cookie
  A->>A: validate cookie + tenant match
  Note over A: Optional enterprise SSO path uses SAML/OIDC instead of password.
```

Rules:

- **No access/refresh token in browser storage.** The browser only has an encrypted session cookie.
- Cookies: `HttpOnly`, `Secure` in production, `SameSite=Lax`, **host-only** (no `Domain`), narrow
  `Path`. Separate tenant domains therefore have separate sessions.
- CSRF: origin check for state-changing requests; double-submit token later.
- Session idle timeout 30 min (admin 15 min) is planned; absolute lifetime 8 h.
- Step-up MFA for money movement, role changes, transcript issuance, bulk export (planned).
- Logout revokes the `identity.sessions` row and clears the cookie.
- Tenant switch means visiting another host and authenticating there; it never reuses the cookie.
- CSP with nonces/hashes; no inline scripts; `frame-ancestors 'none'`.

## 4. BFF responsibilities

| Responsibility                 | In BFF         | In domain service |
| ------------------------------ | -------------- | ----------------- |
| Session cookie handling        | ✅             | —                 |
| Login/logout/session endpoints | ✅             | —                 |
| Response shaping for UI        | ✅             | —                 |
| Aggregating 2–3 services       | ✅ (read-only) | —                 |
| Business invariants            | ❌             | ✅                |
| Database access                | ❌             | ✅                |
| Authorization decision         | Enforce        | Decide/verify     |
| File upload signing            | Request        | ✅                |
| Rate limiting                  | Edge + gateway | Per-tenant quotas |

BFF routes live in `apps/<app>/server/api/**`. They may call services only through typed clients
generated from OpenAPI/contracts. They must not contain SQL or Drizzle.

## 5. Data fetching and state

| Concern      | Choice                                                                            |
| ------------ | --------------------------------------------------------------------------------- |
| Server data  | `useAsyncData` / `useFetch` against BFF routes                                    |
| Mutations    | `$fetch` with typed request/response, optimistic UI only where safe               |
| Client state | Pinia for UI/session-adjacent state only; no duplicated server truth              |
| Forms        | Zod schema shared with server; validate on blur + submit; server is authoritative |
| Realtime     | SSE/WebSocket to a DO (messaging, live trip, presence) with reconnect/backoff     |
| Offline      | IndexedDB queue for attendance/marks; sent by the open app, not by the service worker; conflicts are shown      |
| Pagination   | Cursor-based; virtualized tables for large lists                                  |
| Errors       | Problem Details → user-friendly message + recovery action + trace ID              |

**Server state rule:** after a mutation, update from the response or revalidate; never assume the
write succeeded because the request returned 200 without a body. Show "processing" for async work.

### 5.1 Nuxt auto-imports (non-negotiable)

- Nuxt auto-imports Vue APIs, components, composables and `app/utils` functions. Keep this enabled;
  do not disable it to satisfy a local preference.
- Explicit imports are allowed/required only for: server-only libraries, type-only imports, Node
  built-ins, third-party modules with side effects, or a deliberate name collision.
- `apps/portal/nuxt.config.ts` sets `imports.autoImport = true` explicitly as a guard. A composable
  such as `useAppInfo()` is consumed without an import.
- The standalone Nitro services are **not** Nuxt apps, so they import `defineHandler` from
  `nitro` explicitly. Portal server routes import theirs from `nuxt/server`. That is a runtime/type requirement, not a frontend convention.

## 6. Rendering and performance

| Technique | Use |
|---|---|
| SSR | Authenticated first paint, SEO for public pages |
| Streaming | Large dashboards; shell first, data streams |
| Islands | Public pages with small interactive islands |
| Route rules | Cache public pages; `no-store` for private; stale-while-revalidate for reference data |
| Code splitting | Per-route; heavy charts/editors lazy |
| Image optimisation | Cloudflare Images; responsive `srcset`; AVIF/WebP |
| Video | Cloudflare Stream; signed playback for private content |
| Fonts | Self-hosted, subset, `font-display: swap` |
| Third parties | Avoid; if required, isolate and consent |

Budgets (enforced in CI):

- Initial JS ≤ 170 KB gzip per app shell (excluding lazy route chunks).
- LCP p75 ≤ 2.5 s on 3G Fast / mid-tier Android.
- INP p75 ≤ 200 ms.
- CLS ≤ 0.1.
- No layout shift from late-loading fonts/ads (no ads).
- Lighthouse performance ≥ 90 on key routes.

## 7. Design system and accessibility

- `packages/ui` wraps Nuxt UI + Tailwind tokens; no ad-hoc colours/spacing in pages.
- WCAG 2.2 AA is a release gate: semantic HTML, labels, focus management, keyboard, contrast,
  target sizes, reduced motion, error identification.
- Every component has stories and axe tests; every page has a Playwright accessibility check.
- Forms: visible labels, inline errors, `aria-describedby`, no colour-only status.
- Tables: caption, sortable headers, row actions accessible by keyboard.
- Modals: focus trap, Escape, restore focus, `aria-modal`.
- Age-appropriate UI for learners: simplified language, larger targets, no dark patterns.
- RTL support via logical CSS properties; no hard-coded left/right.

## 8. Internationalisation

- Vue I18n with ICU message format.
- Per-user locale, per-tenant default, fallback chain.
- Localized dates, numbers, currency, names and addresses.
- Translation keys are code-reviewed; no concatenated sentences.
- Content (not just UI) can be localized: templates, consent, report comments.
- Timezones: display in institution timezone; store UTC.
- Currency: ISO 4217; minor-unit formatting at the edge; never float arithmetic.

## 9. Caching and multi-tenancy in the frontend

- Public pages: cache by host + locale + programme; purge by tag on content change.
- Authenticated pages: never cached at the edge.
- Tenant branding resolved from host before render; unknown host → neutral 404.
- No tenant data in shared client bundles or static props.
- Session/tenant context is server-side; the client receives only what it needs.
- Search/indexed pages exclude private data.

## 10. File uploads and downloads

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as BFF
  participant D as document-service
  participant R as R2

  U->>A: request upload (filename, size, type, checksum)
  A->>D: create upload intent
  D-->>A: presigned PUT + document id
  A-->>U: signed URL (≤ 15 min)
  U->>R: PUT file (direct, no BFF payload)
  U->>A: complete upload
  A->>D: verify object (HEAD), enqueue scan
  D->>R: scan via Queue consumer
  D-->>A: status (clean/quarantined)
```

- Validate type, size, extension and magic bytes; never trust `Content-Type`.
- Virus scan before availability; quarantine bucket for failures.
- Downloads use short-lived signed URLs with `Content-Disposition: attachment`.
- No user-controlled paths; R2 keys are generated.
- Images re-encoded to strip EXIF (including GPS) unless explicitly required.

## 11. Real-time and offline

| Feature            | Mechanism                            | Failure behaviour                      |
| ------------------ | ------------------------------------ | -------------------------------------- |
| Messaging          | WebSocket to DO, fallback to polling | Queue messages; show "reconnecting"    |
| Live trip          | DO state + SSE                       | Last known position + timestamp        |
| Working offline | Service worker, device database and a queue of changes | Reads come from the device; changes wait and are sent later |
| Notifications      | Web Push + in-app inbox              | In-app always available                |

**Offline first ([ADR-0014](../../adr/0014-offline-first.md)). Built for registers, assessments, marks, the timetable, learners and receiving payments; the other modules follow.** Every feature states its group: works
offline, prepared offline and completed when connected, or needs internet (with a reason).

- Changes carry an ID made on the device; the server applies each ID once.
- Conflicts are shown to a person, never silently overwritten.
- "Saved on this device" until the server has answered; no fake success.
- A device holds only what its user may see, encrypted, and is cleared when access ends.
- Signed-in pages must open without the server, so they cannot depend on being rendered there.
- How it is built: [code guide, section 6r](../../guides/code-guide.md#6r-working-offline).

## 12. Frontend security

- Strict CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`.
- No `v-html` with user content; sanitize with a vetted library if absolutely required.
- URL parameters validated; no open redirects.
- CSRF protection and origin checks.
- No secrets in `NUXT_PUBLIC_*`; assume all client config is public.
- Dependency and bundle scanning in CI; no unvetted third-party scripts.
- Auth guards are UX only; server enforces every permission.
- Sensitive pages set `no-store` and disable bfcache where appropriate.
- Clickjacking protection; frame ancestors none.

## 13. Testing

| Level         | Tool                            | Scope                                   |
| ------------- | ------------------------------- | --------------------------------------- |
| Unit          | Vitest                          | composables, stores, formatters, guards |
| Component     | Vitest + Testing Library        | UI behaviour, a11y roles                |
| Visual        | Playwright screenshots          | Design system regressions               |
| E2E           | Playwright                      | Critical journeys per persona           |
| Accessibility | axe-core                        | Every page/component                    |
| Performance   | Lighthouse CI                   | Budgets on key routes                   |
| Contract      | Generated clients + mock server | BFF ↔ services                          |

Critical E2E journeys: login/MFA, apply, enrol, take attendance (online/offline), enter marks,
publish results, pay invoice, download receipt, invite guardian, switch tenant, export report.

## 14. Deployment

- Each app is a Worker; preview deployment per PR with an isolated tenant and database branch.
- Static assets fingerprinted and cached immutably.
- Environment config via `wrangler` vars; secrets via Secrets Store.
- Rollback via Cloudflare deployment versions; database changes are backward-compatible.
- Feature flags gate incomplete UI; no dead routes in production.
- Synthetic checks per region for login and public pages.
