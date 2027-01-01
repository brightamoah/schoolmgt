# 0015 — Fewer, larger services

> **Status:** Accepted · **Date:** 2026-12-29 · **Owner:** Architecture
> **Amends:** [ADR-0009](0009-phased-service-delivery.md) (the list of services per phase; "merge before split" stays)

## Context

ADR-0009 planned 33 deployables by the end of Phase 4, for a team of about 20. The team is much smaller, and practice
showed that enrolment, registers, marks and fees need each other's rows in one transaction. They are already served
together by `academic`, in separate database schemas.

## Decision

| Service | Owns |
|---|---|
| `tenant` | Schools, addresses, branding, **modules per school** |
| `identity` | Accounts, roles, organogram, audit log, owner console |
| `academic` | School structure, learners, consent, support plans, attendance, timetable, assessment, results, admissions, fees, homework, behaviour, health |
| `staff` (new, stage 2) | Staff files, contracts, leave, staff attendance, payroll |
| `operations` (new, stage 1) | Requests and approvals, **documents**, letter templates; later assets, stores, petty cash, purchasing, library, transport, hostel, meals, visitors |
| `notification` | Email, SMS, WhatsApp, conversations, the **in-app notification list** |
| `finance` (new, stage 11) | Accounts, journals, bank reconciliation, statements |
| `translation` | Translations while developing |

- `gateway`, `authorization` and `audit` stay as they are until there is a reason to build or remove them.
- Every area keeps its own database schema, and only its owning service writes there, so it can move out later.
- **Postings to accounting** go through a queue. The source writes its record and an outgoing entry in one transaction,
  and `finance` makes one journal per entry ID. Fees, payroll and petty cash never wait for accounting.
- Each service that accepts changes keeps the IDs of changes already applied
  ([ADR-0014](0014-offline-first.md)).

**Changed 2027-01-01:** requests and approvals start inside `identity`, in their own schema `workflow`. Finding who decides needs the
organogram, roles and people in the same transaction, and a new Worker for one table of requests was not worth its setup. They move to
`operations` when that service starts.

## Consequences

**Positive:** far fewer deployments, contracts and failure points; salaries stay apart from everything else.

**Negative:** `academic` is large and has the most traffic. It is the first to be split if its size, deploy time or limits
become a problem.

## Alternatives considered

| Option | Why rejected |
|---|---|
| The 33 deployables of ADR-0009 | Too much to run for this team, and it breaks up work that needs one transaction |
| Everything new in `academic` | Salaries and learner data would share one service and its access |
| Accounting inside `operations` | The books also cover fees and payroll, and need stricter access |

## References

- [Service catalog](../architecture/system/service-catalog.md)
- [Feature roadmap](../plans/roadmap/feature-roadmap.md)
