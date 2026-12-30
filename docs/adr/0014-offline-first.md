# 0014 — Offline first

> **Status:** Accepted · **Date:** 2026-12-29 · **Owner:** Product & Architecture
> **Amends:** [ADR-0006](0006-nuxt-bff-frontend.md) (offline was limited to attendance, roll call and emergency contacts)

## Context

Schools lose their internet connection often, and work cannot stop when they do. Almost every operation must therefore
work without internet and reach the cloud when the connection returns.

Nothing in the portal works offline today. Pages are rendered by the server, data is read from the API, and every save
waits for the server. Adding offline to each finished module later would mean rebuilding its screens and routes, so the
decision is made before the next modules start.

Some things cannot be finished on one device alone: another person may be changing the same record, a class may be full,
and an email cannot leave the building. The design has to say so honestly instead of pretending everything is saved.

## Decision

**Every feature is designed to work offline. Needing the internet is the exception, and it has to be justified.**

### 1. Three groups of operations

| Group | Meaning | Examples |
|---|---|---|
| **A. Works offline** | Done on the device, sent later | Registers, marks, learner and staff details, lesson notes, visits, stock and asset movements, cash received, requests, homework, everything people read |
| **B. Prepared offline, completed when connected** | The person finishes their part; the server decides or carries it out | Enrolment into a class with limited places, approvals, publishing results, issuing invoices, leave, emails and SMS, payroll approval |
| **C. Needs internet** | Cannot be right or safe on one device | First sign-in on a device, passwords and two-step sign-in, roles and permissions, online payments, public pages, checking a transcript, the owner console |

Each feature states its group in its design. A feature goes in group C only with a reason.

### 2. How it works

1. **The app opens without internet.** A service worker keeps the app itself on the device, and the portal can be
   installed on phones and computers.
2. **Data is on the device.** What a person needs is stored in the browser's database (IndexedDB, section 7) and loaded
   again while connected.
3. **Changes wait in a queue.** Each change has a UUIDv7 made on the device, the version of the record it started from,
   the time it was made and the person who made it. The queue survives closing the browser.
4. **Each change counts once.** The server stores the change's ID in the same transaction as the change itself.
   Sending it twice gives the same answer and no second record.
5. **The server decides.** Validation, permissions, modules and closed periods are checked again when the change arrives.
   The device never decides access.
6. **PostgreSQL stays the source of truth.** The device holds a copy and a queue.

### 3. When two people change the same thing

- Entries that only add (payments, visits, movements, messages) are all kept.
- Different fields of one record are combined.
- The same field changed twice is **shown to a person who chooses**. The last one never wins silently.
- A change the server refuses stays visible with the reason, and can be corrected and sent again or discarded.

### 4. What people see

- A change made offline says **"Saved on this device"**, never "Saved". The server's own message follows when it arrives.
- One indicator in the header shows offline, sending, or how much waits. The Offline page lists what waits and what was
  refused, and says when everything is up to date. The indicator is hidden then.
- Signing out, or clearing a device, warns when changes have not been sent.

### 5. Numbers and money

- Final numbers still come only from the server. Offline records show a temporary reference.
- A device used for collecting cash may reserve a block of receipt numbers while connected, so a receipt given offline
  has its final number. Unused numbers are recorded, so gaps can be explained.
- Balances on a device show when they were last updated.

### 6. Safety on the device

- A device holds only what its user may see: a teacher's own classes, not the whole school.
- Data is encrypted, and opened offline with a PIN set while connected. Several people can share a device, each with
  their own data.
- Offline use ends after a set number of days without contact (7 by default). A blocked account or lost device is
  cleared the next time it connects.
- Salaries, health, support plans and safeguarding records are kept off devices unless an administrator approves that
  device.
- Changes made by someone who has lost access in the meantime are refused and shown to an administrator.

### 7. Where the data is kept: IndexedDB, behind a layer of our own

IndexedDB was compared with SQLite, which can also run in a browser (as WebAssembly, with its file in the browser's
private file system).

| | IndexedDB | SQLite in the browser |
|---|---|---|
| Download | Nothing, it is part of the browser | Several hundred KB before the first use |
| Browsers | All, also older phones | Recent versions only |
| Several tabs | Work at the same time | One tab has to own the file and answer for the others |
| Service worker | Can read the queue | Cannot open the usual file |
| Content security policy | No change | Must allow WebAssembly |
| Encryption | We encrypt each record; the names of its keys stay readable | Not in the standard build |
| Questions it can answer | Simple lookups; no joins or totals | Full SQL |
| Large amounts | Slow for reports over many thousands of records | Much better |
| Changing the structure | Simple version numbers | Real migrations on every device |

Neither one solves the rest: a browser may remove both, and the queue, sending, conflicts and PIN are ours either way.

**Decision: IndexedDB.** A teacher's device holds a few classes, where simple lookups are enough, and cheap phones and
shared computers matter more than reports without internet.

**It can be replaced.** Everything goes through the `DeviceStore` interface (`apps/portal/app/lib/device/store.ts`), which
has five functions. Only `indexedDbStore.ts` knows IndexedDB (through the Dexie library) and only `openStore.ts` chooses the
store. Pages, the queue and encryption never see either. Every store has to pass the same tests
(`apps/portal/test/device/storeContract.ts`), so another one can take its place without changing a screen.

**Look at this again** when finance or administrators need large reports without internet.

## Consequences

**Positive:** lessons, registers and the cash desk continue without internet; screens open faster everywhere; repeated
requests become safe.

**Negative:** more work for each feature, deletions have to be remembered so devices can learn of them, conflicts need
screens, school data exists on devices, and every journey has to be tested offline as well.

**Limits that remain:**

- A browser can remove stored data when a device is full or a site has not been used for a while. Installing the app and
  asking for lasting storage lowers the risk but does not remove it, so people are reminded to connect.
- Not every browser sends the queue while the app is closed. It is always sent when the app is opened.
- A lost device cannot be cleared until it connects; the PIN, encryption and time limit protect it until then.
- The Free Workers plan allows 10 ms per request, so changes are sent in small groups.

**Rules this changes:** the rule that marks, registers, money and enrolment "wait for the server" becomes: show them as
saved on this device, never as finished, until the server has answered.

## Alternatives considered

| Option | Why rejected |
|---|---|
| Offline for attendance only | Does not meet the need; most work would still stop |
| Add offline after all modules are built | Every screen and route would be built twice |
| A server in each school | Hardware, updates and backups at every school; hard to support |
| Native apps | Several code bases, and shared school computers need the browser anyway. Can follow later on the same queue |
| A sync product that copies the database to devices | Another supplier holding school data, and its access rules would have to repeat ours. Compared again when stage 1 is designed |

## References

- [Feature roadmap](../plans/roadmap/feature-roadmap.md), stage 1
- [Frontend architecture, section 11](../architecture/system/frontend-architecture.md#11-real-time-and-offline)
