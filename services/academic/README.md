# academic-service

Owns the academic structure of each institution: academic years and their periods (terms,
semesters, blocks, intakes), education levels, programmes, subjects/courses and classes with their
teachers. Tables live in the `academic` PostgreSQL schema with forced row-level security.

It also serves **learner records** (learners, guardians, enrolments, houses) from the `student`
schema under `/internal/v1/student/**`. They belong to the planned student-service; they live here
for now because enrolment locks and checks academic classes and years in the same transaction.
Routes, queries (`src/queries/student/`) and tables are kept separate so they can move out later.

The **schedule** (school day, timetables, activities) is under `/internal/v1/schedule/**`; see section 6l
of the code guide.

- Port in development: **3008** (`pnpm --filter @athena/academic-service dev`).
- Every route is under `/internal/v1/academic/**` and requires `x-athena-internal-token`.
- `institution_id` and `campus_id` refer to tenant-service rows by value; `user_id` on class
  teachers refers to identity-service users by value. There are no cross-service foreign keys.
- The portal checks permissions (`academics.view` / `academics.manage`) and that the institution
  belongs to the tenant before calling this service.

See `docs/architecture/domain/academics-and-assessment.md` and `docs/guides/code-guide.md`.

## Endpoints

All routes live under `/internal/v1/academic`. Reads and deletes take `tenant_id` (and
`institution_id` for lists) in the query string; writes take them in the body. Every request runs
inside `withTenant` (row-level security) and also filters by `tenant_id`. Responses are
`{ data }` parsed through the contracts schema; deletes return `{ ok: true }` with status 200.
Errors use `statusText` as a stable code; `data.params` holds facts for the message (names, dates).
Any `DELETE` blocked by other records answers 409 `IN_USE` with `params.uses`.

| Method | Path | Returns | Errors |
| --- | --- | --- | --- |
| GET | `summary` | `academicSummaryResponseSchema` | — |
| GET | `years` | years (newest first) with periods and `class_count` | — |
| POST | `years` | year (201), with the dated periods sent along | 409 `YEAR_NAME_TAKEN` |
| PUT | `years/:id` | year; saves all its periods too when they are sent | 404 `YEAR_NOT_FOUND`, 409 `YEAR_CLOSED` / `YEAR_CHANGED` / `PERIODS_OUTSIDE_YEAR` / `PERIOD_CLOSED` / `PERIOD_STARTED` / `PERIOD_IN_USE` / `YEAR_NAME_TAKEN` |
| POST | `years/:id/status` | year | 404 `YEAR_NOT_FOUND`, 409 `INVALID_STATUS_CHANGE` |
| DELETE | `years/:id` | `{ ok: true }` | 404 `YEAR_NOT_FOUND`, 409 `YEAR_STARTED` / `IN_USE` |
| POST | `years/:id/periods` | parent year (201) | 404 `YEAR_NOT_FOUND`, 409 `YEAR_CLOSED` / `PERIOD_OUTSIDE_YEAR` / `PERIOD_OVERLAP` |
| PUT | `years/:id/periods/:period_id` | parent year | 404 `YEAR_NOT_FOUND` / `PERIOD_NOT_FOUND`, 409 `YEAR_CLOSED` / `PERIOD_CLOSED` / `PERIOD_OUTSIDE_YEAR` / `PERIOD_OVERLAP` |
| POST | `years/:id/periods/:period_id/status` | parent year | 404 `YEAR_NOT_FOUND` / `PERIOD_NOT_FOUND`, 409 `YEAR_NOT_ACTIVE` / `INVALID_STATUS_CHANGE` |
| DELETE | `years/:id/periods/:period_id` | `{ ok: true }` | 404 `YEAR_NOT_FOUND` / `PERIOD_NOT_FOUND`, 409 `PERIOD_STARTED` / `IN_USE` |
| GET | `levels` | levels by sequence | — |
| POST | `levels` | level (201), appended last | 409 `CODE_TAKEN` |
| PUT | `levels/:id` | level | 404 `LEVEL_NOT_FOUND`, 409 `CODE_TAKEN` |
| DELETE | `levels/:id` | `{ ok: true }` | 404 `LEVEL_NOT_FOUND`, 409 `LEVEL_IN_USE` |
| POST | `levels/reorder` | all levels | 422 `INVALID_LEVEL_ORDER` |
| POST | `levels/template` | all levels (201) | 409 `LEVELS_EXIST` |
| GET / POST | `programmes` | list / programme (201) | 409 `CODE_TAKEN` |
| PUT / DELETE | `programmes/:id` | programme / `{ ok: true }` | 404 `PROGRAMME_NOT_FOUND`, 409 `CODE_TAKEN` / `PROGRAMME_IN_USE` |
| GET / POST | `courses` | list / course (201) | 409 `CODE_TAKEN` |
| PUT / DELETE | `courses/:id` | course / `{ ok: true }` | 404 `COURSE_NOT_FOUND`, 409 `CODE_TAKEN` |
| GET | `classes` | classes (optional `academic_year_id`), by level then name, with teachers | — |
| POST | `classes` | class (201) | 409 `YEAR_CLOSED` / `CODE_TAKEN`, 422 `INVALID_REFERENCE` |
| PUT / DELETE | `classes/:id` | class / `{ ok: true }` | 404 `CLASS_NOT_FOUND`, 409 `YEAR_CLOSED` / `CODE_TAKEN`, 422 `INVALID_REFERENCE` |
| PUT | `classes/:id/teachers` | class | 404 `CLASS_NOT_FOUND` |

Class delete also returns 409 `CLASS_IN_USE` once learners have been enrolled in the class.

### Learner endpoints (`/internal/v1/student`)

Learner mutations return the full learner (`learnerResponseSchema`) with health notes; `GET
learners/:id` includes them only with `include_health=true` (set by the portal for
`learners.manage`).

| Method | Path | Returns | Errors |
| --- | --- | --- | --- |
| GET | `learners` | page of learners (`search`, `status`, `house_id`, `academic_year_id`, `level_id`, `class_group_id`, `not_enrolled_in_year_id`, `page`, `page_size`) | — |
| POST | `learners` | learner (201); optional `guardians[]` and `enrolment`; blank `admission_number` is generated | 404 `GUARDIAN_NOT_FOUND`, 409 `ADMISSION_NUMBER_TAKEN` / `ADMISSION_NUMBER_UNAVAILABLE` / `GUARDIAN_ALREADY_LINKED` / enrolment errors, 422 `INVALID_REFERENCE` |
| GET | `learners/counts` | current learners and those enrolled in the active year | — |
| GET / PUT | `learners/:id` | learner | 404 `LEARNER_NOT_FOUND`, 409 `ADMISSION_NUMBER_TAKEN`, 422 `INVALID_REFERENCE` |
| POST | `learners/:id/status` | learner | 404 `LEARNER_NOT_FOUND`, 409 `STATUS_UNCHANGED`, 422 `INVALID_DATE` |
| GET / PUT / DELETE | `learners/:id/photo` | the image / `{ photo_version }`; PUT takes the image itself as its body | 404 `PHOTO_NOT_FOUND` / `LEARNER_NOT_FOUND`, 413 `PHOTO_TOO_LARGE`, 415 `PHOTO_TYPE_INVALID` |
| POST | `learners/:id/guardians` | learner (201) | 404 `LEARNER_NOT_FOUND` / `GUARDIAN_NOT_FOUND`, 409 `GUARDIAN_ALREADY_LINKED` |
| PUT / DELETE | `learners/:id/guardians/:guardian_id` | learner | 404 `GUARDIAN_NOT_FOUND` |
| POST | `learners/:id/enrolments` | learner (201) | 409 `YEAR_CLOSED` / `CLASS_ARCHIVED` / `CLASS_FULL` / `ALREADY_ENROLLED` / `LEARNER_NOT_ACTIVE`, 422 `INVALID_REFERENCE` |
| POST | `learners/:id/enrolments/:enrolment_id/move` | learner | 404 `ENROLMENT_NOT_FOUND`, 409 `ENROLMENT_CLOSED` / `SAME_CLASS` / enrolment errors, 422 `DIFFERENT_YEAR` / `INVALID_DATE` |
| POST | `learners/:id/enrolments/:enrolment_id/end` | learner | 404 `ENROLMENT_NOT_FOUND`, 409 `ENROLMENT_CLOSED`, 422 `INVALID_DATE` |
| POST | `enrolments/bulk` | class roster (201); all or nothing | as enrol, plus 404 `LEARNER_NOT_FOUND` |
| GET | `roster` | active learners of a class with its capacity | 404 `CLASS_NOT_FOUND` |
| GET | `guardians/lookup` | guardians with this E.164 phone and their learners | — |
| GET / POST | `houses` | houses with learner counts / house (201) | 409 `CODE_TAKEN` |
| PUT / DELETE | `houses/:id` | house / `{ ok: true }` | 404 `HOUSE_NOT_FOUND`, 409 `CODE_TAKEN` / `HOUSE_IN_USE` |

Enrolment locks the class row (`SELECT … FOR UPDATE`) before counting, so two registrars cannot
both take the last place. Unique violations are mapped by constraint name
(`rethrowStudentUnique`).

### Rules

- Statuses move planned → active → closed only. Activating a year closes the institution's
  previous active year (and its active period); closing a year closes its active period.
- Activating a period requires an active year and closes the year's other active period.
- Period and year-status changes lock the year row (`SELECT … FOR UPDATE`) so concurrent edits
  cannot create overlaps or two active years.
- Level templates per institution type and the even period split live in `src/utils/templates.ts`.

## Layout

- `src/routes/internal/v1/academic/**` — thin handlers: validate, open `withTenant`, call queries.
- `src/queries/academic/<entity>.ts`, `src/queries/student/<entity>.ts` — every database query.
- `src/utils/` — DTO mappers, templates, calendar rules, error helpers.
- `test/` — unit tests for templates, rules, mappers and learner rules (`pnpm --filter @athena/academic-service test`).
