# Feature Roadmap

> **Status:** Proposed · **Owner:** Product · **Version:** 1.1 · **Date:** 2026-12-29
>
> What Athena still needs to run a whole school, in the order we build it. It details Phase 4 of the
> [SDLC plan](../delivery/sdlc-plan.md) and what Phase 3 left open. Whether an action is done is recorded only in
> the [action checklist](../delivery/action-checklist.md).

## 1. How it fits every school

Two ideas shape everything below: **each school uses only what it needs**, and **almost everything works without
internet** and reaches the cloud when the connection returns ([ADR-0014](../../adr/0014-offline-first.md)).

A crèche does not need exam boards, and a day school does not need hostels. Athena is therefore one product made of
**modules**, and each school switches on what it uses. There is no separate version per school type.

### 1.1 Rules for modules

1. **Three steps decide what a person sees.** The system owner *allows* a module for a customer, the school's
   administrator *switches it on* for each school, and a *permission* decides who uses it.
2. **The server enforces it.** A module that is off is missing from the menu, search, dashboard and role settings,
   and its routes refuse requests.
3. **Switching off never deletes.** Records stay, and return when the module is switched on again.
4. **Modules know what they need.** Payroll needs Staff, for example. Switching on offers the missing one, and
   switching off names what depends on it.
5. **The school type only suggests.** A new school starts with the set below and can change it at any time.
6. **Money links are optional.** A library fine goes on an invoice if Fees is on, and is only noted if it is off.

### 1.2 Rules for working offline

1. **Offline is the normal case.** Every feature says which group it belongs to: *works offline*, *prepared offline and
   completed when connected*, or *needs internet*. The last one needs a reason.
2. **Nothing is lost or counted twice.** Changes wait on the device and are sent once the connection returns.
3. **Honest words.** "Saved on this device" until the server has answered.
4. **People settle conflicts.** When two people changed the same thing, somebody chooses.
5. **A device holds only what its user may see**, encrypted and opened with a PIN.

| | Works offline | Prepared offline, completed when connected | Needs internet |
|---|---|---|---|
| **Built modules** | Registers, marks, learner details, timetable, calendar, looking things up, cash received | Enrolment, applications entered by staff, invoices, publishing results, announcements | First sign-in on a device, passwords, roles, public pages, Excel set-up |
| **Staff and payroll** | Staff details, sign in and out, own requests | Leave, approvals, pay runs | Payment files |
| **Property and spending** | Hand over, return, counts, stock movements, vouchers | Purchases, top-ups | – |
| **School life** | Homework, visits, library loans, roll call, bus register, meals, diary | Exeats, fines on invoices | Live bus position |
| **Messages** | Reading and writing | Sending | – |

### 1.3 Catalogue and suggested sets

● switched on for a new school · ○ available · – rarely useful, still available

| Module | Stage | Needs | Crèche, nursery | Basic, primary | JHS, SHS | TVET | College, university | Training |
|---|---|---|---|---|---|---|---|---|
| Core: schools, people, roles, academics, learners, audit | Built | | ● | ● | ● | ● | ● | ● |
| Admissions | Built, 8 | Core | ● | ● | ● | ● | ● | ● |
| Attendance | Built | Core | ● | ● | ● | ● | ○ | ● |
| Timetable | Built, 6 | Core | ○ | ● | ● | ● | ● | ● |
| Assessment and report cards | Built, 9 | Core | ○ | ● | ● | ● | ● | ● |
| Fees | Built, 3 | Core | ● | ● | ● | ● | ● | ● |
| Announcements | Built | Core | ● | ● | ● | ● | ● | ● |
| Requests and approvals | 1 | Core | ● | ● | ● | ● | ● | ● |
| Staff and leave | 2 | Requests | ● | ● | ● | ● | ● | ● |
| Payroll | 4 | Staff | ○ | ○ | ○ | ○ | ● | ○ |
| Assets and stores | 5 | Core | ○ | ○ | ● | ● | ● | ○ |
| Petty cash and expenses | 5 | Requests | ● | ● | ● | ● | ● | ● |
| Purchasing | 5 | Requests | – | ○ | ○ | ○ | ● | ○ |
| Messages: SMS, WhatsApp, conversations | 7 | Core | ● | ● | ● | ○ | ○ | ○ |
| Transcripts and GPA | 9 | Assessment | – | – | ● | ● | ● | ○ |
| Course registration | 9 | Transcripts | – | – | – | ○ | ● | ○ |
| Homework and resources | 10 | Core | – | ● | ● | ● | ● | ● |
| Library | 10 | Core | – | ○ | ● | ○ | ● | – |
| Transport | 10 | Core | ○ | ○ | ○ | ○ | ○ | – |
| Hostel | 10 | Core | – | – | ○ | ○ | ○ | – |
| Learner support and safeguarding | 10 | Core | ○ | ● | ● | ○ | ○ | – |
| Health and sickbay | 10 | Core | ● | ○ | ● | ○ | ○ | – |
| Behaviour, clubs and houses | 10 | Core | – | ○ | ● | ○ | ○ | – |
| Meals | 10 | Core | ○ | ○ | ○ | – | – | – |
| Early years diary | 10 | Core | ● | – | – | – | – | – |
| Workshops and placements | 10 | Assessment | – | – | – | ● | ○ | ○ |
| Front desk and visitors | 10 | Core | ○ | ○ | ○ | ○ | ○ | ○ |
| Accounting | 11 | Core | – | ○ | ○ | ○ | ● | ○ |
| Online payments | On hold | Fees | ○ | ○ | ○ | ○ | ○ | ○ |

A boarding school also starts with Hostel and Health on. Core cannot be switched off.

## 2. The stages

| Stage | Outcome | Depends on |
|---|---|---|
| **1. Foundations** | The app works offline, each school has its own modules, and approvals, documents, letters and notifications exist once for all | – |
| **2. Staff** | Every employee has a file, a staff ID, a contract and leave, and helps themselves | 1 |
| **3. Fees completion** | Fees are complete without online payments: credit notes, scholarships, statements, refunds | 1 |
| **4. Payroll** | Salaries are calculated, approved and paid, with payslips and statutory reports | 2 |
| **5. Property and spending** | The school knows what it owns, who has it and where cash goes | 1, 2 |
| **6. Timetable** | Timetables are generated, absent teachers covered and exams scheduled | 2 |
| **7. Messages** | Families are reached by SMS and WhatsApp, and can write to teachers | 1 |
| **8. Admissions** | Applicants upload documents and answer the school's own questions | 1 |
| **9. Results** | GPA, transcripts that can be verified, and progression rules | 1 |
| **10. School life** | Homework, library, transport, hostel, health and more, each its own module | 1, 5 |
| **11. Accounting** | Fees, payroll and spending end up in one set of books | 4, 5 |
| **12. Reports and connections** | Group reports, report builder, exports and other systems | All |
| **On hold. Online payments** | Families pay invoices and application fees with Paystack | – |

Stages are finished one at a time, and each ends with something a school can use. Stages 7, 8 and 9 do not depend on
4 to 6, so they can move forward if a pilot school needs them sooner.

## 3. Stage 1: Foundations

Built in two parts, offline first, because every later screen is built on it.

### 3.1 Part A: Offline

**Status:** built. Everything in the table works, and `pnpm test:offline` tries the main journeys in a real browser. What still
needs internet, and why:

| Needs internet | Why |
|---|---|
| Changing health notes, and all absences | They say who is ill. Health notes can be read offline on a device an administrator approved |
| Removing a photo, reopening results, editing or deleting an announcement | Rare, and other people see the result at once |
| Issuing invoices or publishing results for many at once | The server works out the amounts and the list of people |
| Portal access, people, roles, settings, academic setup, audit log | They decide what others may do |
| Applications and offers | Applicants use the public site, and places are limited |

| Feature | What it does |
|---|---|
| **App on the device** | Opens without internet and can be installed on phones and computers |
| **Data on the device** | Each person's own data, refreshed with only what changed, removed when access ends |
| **Queue of changes** | Kept when the browser closes, sent in order, counted once |
| **Sync status** | One indicator (offline, sending, up to date) and a page with what waits, what was refused and why |
| **Conflicts** | Changes to different fields are combined; the same field shows both versions to choose from |
| **Offline unlock** | PIN per person and device, shared devices, time limit without contact, list of devices to clear |
| **Existing modules** | Moved over in this order: registers; marks; learners and classes; timetable and calendar; cash received with reserved receipt numbers; everything else that is read |

**Done when** a teacher takes registers and enters marks for a day without internet, closes the browser, reconnects, and
everything arrives exactly once, also when a colleague changed the same class.

### 3.2 Part B: Shared building blocks

Later stages would otherwise each build their own version of these.

| Feature | What it does |
|---|---|
| **Modules** (built for the six modules that exist) | Owner console: allow modules per customer. Settings › Modules: switch them on per school, with what each needs. Existing schools keep everything they use now |
| **Roles per school** (built) | A role counts for all schools of a customer, or for chosen ones, such as a bursar for two of three. Roles people have today keep counting for all. Needed before salaries and staff files exist |
| **Approval steps** (built, except reminders) | One engine for every approval: steps in order, by position in the organogram, role or named person; limits by amount; a stand-in while somebody is away; reminders; nobody approves their own request |
| **Request forms** (built with fixed fields; own fields are next) | Schools design forms (text, number, date, choice, person, file) and choose who may send them and who approves. Ready-made: general request, maintenance, transport, stationery, event or trip, letter, IT help |
| **Documents** | Private files on staff, applicants, learners, assets and requests, with a type, an expiry date and reminders. Checked by content, never public |
| **Letter templates** | One editor with the school's logo, fields to fill in, signature and a QR code to check it. Used by contracts, offers, transcripts and certificates |
| **Consent** | One record per learner and purpose (photos, medical care, trips, WhatsApp, data), with who agreed, when, to which text, and withdrawal |
| **Numbering** | Settings › Numbering accepts new kinds, so vouchers, asset tags, orders, transcripts and credit notes use the school's own formats |
| **Notifications** | A bell with a list in the app, for approvals, answers and reminders; email as today |
| **My work** | One page with what waits for me, what I asked for and where it stands |

**Done when** a school can switch a module off and on without losing data, a person with a role in one school sees
nothing of another, and a two-step request goes from sending to approval with a full history.

## 4. Stage 2: Staff

| Area | Features |
|---|---|
| **Staff file** | Personal details, photo, emergency contact, next of kin, position, department, school, category (teaching, non-teaching, casual, national service). Also for people without an account, such as cleaners and guards |
| **Staff IDs** | Given in the school's format from Settings › Numbering, or typed. Staff ID cards with a QR code. Import and export with Excel |
| **Contracts** | Permanent, fixed-term, part-time, casual and national service; probation, renewal and end dates with reminders; letters from templates; history of every change |
| **Qualifications** | Certificates, teaching licence and training, with expiry reminders |
| **Leave** | Types per school (annual, sick, maternity, study, unpaid …), days earned and carried over, balances, half days, a calendar of who is away, approval, clash warnings |
| **Staff attendance** | Sign in and out on a school device or by QR code, lateness, monthly summary, hours of part-time teachers |
| **Self-service** | My profile with changes that need approval, my documents, my leave, my requests, my timetable; payslips and property join in stages 4 and 5 |
| **Growth and conduct** | Appraisals per year, training records, queries and warnings that only HR sees |
| **Hiring** | Vacancies, applicants, interviews and offers; a hired applicant becomes a staff file |
| **Joining and leaving** | Checklists; a leaver is cleared of property, books and money owed, and the account closes on the last day |

**Built in this order:** file, IDs and import; contracts and documents; leave and self-service; attendance; hiring,
appraisals and leaving.

**Done when** a school can import its staff, approve leave end to end and see every contract that ends this term.

## 5. Stage 3: Fees completion

What schools need from Fees before, and without, online payments.

| Area | Features |
|---|---|
| **Corrections** | Credit notes with a reason and approval; refunds paid by bank, cash or mobile money and recorded by staff |
| **Scholarships and discounts** | Schemes with rules (siblings, children of staff, percentage or amount), who pays, start and end; applied when invoices are issued |
| **Balances** | Opening balances for new schools; what is owed or in credit carries over to the next term and year |
| **Statements** | Per learner or family for any period, as PDF or email, one or many |
| **Instalments** | Plans with due dates, and reminders per instalment |
| **Cash desk** | Daily close with a count and difference; works offline |

**Done when** a family with two children, a sibling discount, a balance from last year and a refund gets a statement that
matches a manual calculation.

## 6. Stage 4: Payroll

| Area | Features |
|---|---|
| **Pay structure** | Grades and steps, basic pay, allowances (fixed or percentage), deductions, all with a start date |
| **Statutory rules** | Rules per country with dates, not code. Ghana first: income tax, tax reliefs, SSNIT, second-tier pension, voluntary third tier, and the treatment of bonuses and overtime. Rules and rates are checked against official sources before release |
| **Pay run** | Monthly or other period: draft, calculate, review with differences from last month, approve, lock, paid. The preparer cannot approve |
| **Changes** | Joining or leaving during the month, overtime, extra lessons, unpaid leave and hours from stage 2, bonuses, corrections in a later run |
| **Loans and advances** | Request, approval, monthly repayment, balance |
| **Payslips** | PDF in self-service, and an email saying it is ready |
| **Payment and reports** | Bank and mobile money lists, tax and pension schedules in the format the authorities accept, payroll register, cost per department |

**Safeguards:** salaries have their own permissions, which administrators do not receive automatically; bank details
are encrypted and masked; a locked run never changes.

**Done when** two runs in a row match a school's own calculation to the pesewa, including a joiner, a leaver, a loan and
unpaid leave.

## 7. Stage 5: Property and spending

| Area | Features |
|---|---|
| **Asset register** | Laptops, projectors, furniture, vehicles, books and equipment with a tag, photo, serial number, cost, supplier, warranty, place and condition. Import from Excel, printed QR labels |
| **Assigning** | To a staff member, learner, class or room, one or many at a time. The person confirms receipt; due dates, return with condition, transfer, lost or damaged with an optional charge |
| **Counts and care** | Count by scanning, list of missing items, maintenance plans and faults, disposal with approval, depreciation |
| **Stores** | Stock of stationery, uniforms, cleaning and lab items per store; receive, issue, transfer, low-stock warnings; uniforms and books sold to learners go on an invoice |
| **Petty cash** | Floats with a holder and a limit, vouchers with a receipt photo, categories, approval by amount, top-up, a daily count and a difference report |
| **Expense claims** | Claim, approve, pay back in cash or with the salary |
| **Purchasing** | Suppliers, request, quotations, order, delivery, supplier invoice; delivered items enter stores or the asset register |
| **Budgets** | Per department and term, with a warning or approval when a request goes over |

**Done when** a laptop can be followed from request to purchase, tag, handover, return and disposal, and a petty cash
float balances at the end of a month.

## 8. Stage 6: Timetable

| Area | Features |
|---|---|
| **Rooms** | Room records with type, seats and equipment, replacing typed names |
| **Rules** | Lessons per subject and week, double lessons, teacher hours and free days, room types, joint classes and options |
| **Generator** | Runs in the background of the browser with progress and a stop button. Produces a draft, explains what could not be placed, keeps lessons that were fixed by hand, and compares versions before publishing |
| **Cover** | Approved leave or a sick call shows the lessons without a teacher; suggests free teachers of the subject with a fair share; tells them; counts cover lessons, which payroll can pay |
| **Exams** | Exam periods, papers, rooms, seating, invigilators, clash checks, printed timetables, candidate lists, extra time |

**Done when** a school with 30 classes gets a complete draft without clashes, and a teacher's sick day is covered in a
few clicks.

## 9. Stage 7: Messages

| Area | Features |
|---|---|
| **SMS** | Through a provider, with the school's sender name, credit balance and spending limit, cost before sending, delivery reports |
| **WhatsApp** | Official Business API with approved templates and recorded consent |
| **One composer** | Choose people once and the ways to reach them; falls back to another when one fails; templates; send later |
| **Automatic messages** | Absence, fee reminders, results, leave and approvals, each switched on by the school |
| **Conversations** | Teacher and guardian about one learner, in the app, with office hours, files, reporting, and access for leaders under a clear rule |
| **Choices** | Each person picks the ways and quiet hours, and can opt out. Emergency messages ignore both, need a special permission and are logged |

**Done when** an absence reaches a guardian by SMS, and a guardian's question reaches the teacher and is answered in the
app.

## 10. Stage 8: Admissions

| Area | Features |
|---|---|
| **Documents** | A list per intake (birth certificate, report, photo); upload by phone from the private link; checked, accepted or sent back with a reason |
| **Own questions** | Schools add questions and sections to the form; applicants save a draft and continue later |
| **Selection** | Entrance tests and interviews with dates, scores and a ranked list; the waiting list moves up when a place is free |
| **Offers** | Offer letters from a template, acceptance with conditions, import and export of applications |
| **Application fee** | Recorded by staff first; paid online when payments resume |

**Done when** a family can apply with documents from a phone, and the documents are on the learner's file after
enrolment.

## 11. Stage 9: Results

| Area | Features |
|---|---|
| **GPA** | Credits, grade points, term and cumulative average, repeated courses, classes of award; own rules per school |
| **Course registration** | Learners choose courses per semester within credit limits and prerequisites; adviser approval; add and drop dates |
| **Approval of results** | Department, moderation and exam board, using the approval steps of stage 1; appeals |
| **Progression** | Rules that suggest promote, repeat, probation or graduate; people decide |
| **Transcripts** | From published results only, numbered, with a QR code that anybody can verify online; new versions keep the old ones; requests through a form |
| **Letters and certificates** | Attendance, introduction, testimonial, completion and awards from templates |
| **External exams** | BECE and WASSCE candidate lists and results |

**Done when** an SHS graduate and a tertiary learner each receive a transcript that verifies, and its averages match a
manual calculation.

## 12. Stage 10: School life

Each is its own module and can be built in any order. This order serves most schools first.

| Module | Features |
|---|---|
| **Homework and resources** | Lesson notes and files per class, homework with due dates, hand-in by file or text, marking that can count as an assessment, simple quizzes |
| **Library** | Books and copies with barcodes, lending, returns, reservations, reminders, fines, stock count |
| **Health and sickbay** | Allergies and conditions, visits, medicine given, immunisations, consent, message to guardians. Only for people with the health permission |
| **Learner support and safeguarding** | Support plans with goals, adjustments and review dates; safeguarding concerns with a timeline, only for named people, with a log of who opened them |
| **Behaviour, clubs and houses** | Merits, incidents and sanctions, counselling notes, clubs with members and attendance, house points |
| **Transport** | Vehicles, drivers, routes, stops, who rides, bus register, fees, fuel and repairs through stage 5; live position later |
| **Hostel** | Houses, rooms, beds, allocation, roll call, exeats approved by guardians, visitors, fees |
| **Meals** | Menus, meal plans, allergies, who ate, feeding fees per day |
| **Early years diary** | Meals, naps, mood, photos and milestones; staff per child; pick-up only by known people |
| **Workshops and placements** | Competencies with evidence, workshop hours, attachments with employers, assessors |
| **Front desk** | Visitors, early leaving, letters in and out, complaints with follow-up |
| **Trips and events** | Consent, payment, lists and registers, risk notes |
| **Alumni and parent association** | Directory with consent, events, dues and donations |

## 13. Stage 11: Accounting

- Chart of accounts with a ready-made version for schools, financial years and periods that close.
- Its own `finance` service; other modules send their entries through a queue, each counted once.
- Double entry: fees, payments, payroll, petty cash, purchases and depreciation post by themselves; manual journals
  need approval.
- Bank accounts and bank reconciliation, cash book, supplier balances, budgets against actual figures.
- Trial balance, income and expenditure, balance sheet, unpaid fees by age; export for an outside accountant.

**Done when** the books balance for a full term and every figure opens the documents behind it.

## 14. Stage 12: Reports and connections

- Report builder with saved and scheduled reports; one export log for everything that leaves the system.
- Reports across the schools of a group.
- Data for the education authorities, Google Workspace and Microsoft 365 sign-in, public API and webhooks.
- Push notifications on phones.

## 15. On hold: online payments

Paystack in test mode on local and staging, and live keys only in production.

- Pay an invoice by mobile money or card, from the family page or a private link in the email.
- Confirmed by Paystack's signed message, never by the browser; matched to the invoice; receipt sent.
- Payment of instalments, refunds through Paystack with two approvals, daily comparison with what Paystack paid out.
- Application fees, school shop and trips use the same payment.

Until then staff record payments by hand, and nothing in stages 1 to 11 waits for this.

## 16. Alongside every stage: ready for real schools

| Before | Needed |
|---|---|
| **The first real school** | Production environment, paid Workers plan with full-strength password hashing, error and uptime alerts, a practised restore, privacy review under Act 843, export of all data of a school, closing a school for good, answering requests about personal data, controlled emergency access for the owner |
| **Real salaries (stage 4)** | Tests that prove one school cannot read another's data, encrypted bank details, two-step sign-in for HR and payroll |
| **Health records (stage 10)** | A data protection assessment, a log of who opened a record |
| **More than a few schools** | Automated browser tests, load test, support process |

## 17. How it is built

- **Few services** ([ADR-0015](../../adr/0015-fewer-services.md)). `operations` starts with documents and letters; requests are in `identity` until then; `staff` in stage 2 with staff files and later payroll; `finance` in stage 11. Notifications belong to
  `notification`; timetable, admissions, results, fees, homework, health and learner support to `academic`.
- **Offline first** ([ADR-0014](../../adr/0014-offline-first.md)). A feature is not done until it was tried without internet.
- **The approval engine is shared.** Leave, petty cash, purchases, loans, results and forms use the same steps.
- **Heavy work does not fit the Free plan.** It allows 10 ms of processing per request. Payroll runs go through the
  queue in small parts, and the timetable generator runs in a Web Worker in the browser of the person who starts it. Offline changes are sent in small groups.
- **Everything follows `AGENTS.md`:** Excel import, many at once, confirmation, audit, toasts, phone layout and three
  languages.
- **Each stage delivers** migration, permissions, audit actions, tests, test data for the sample schools, code guide
  and testing steps.

## 18. Decisions needed

| # | Decision | Needed for | Proposal |
|---|---|---|---|
| 1 | Do customers pay per module, or is everything included? | Stage 1 | Include everything during the pilot, and let the owner console limit it later |
| 2 | May administrators see salaries? | Stage 2 | No; the permission is given on purpose and recorded |
| 3 | Which country's payroll rules come first? | Stage 4 | Ghana; other countries as separate rule sets |
| 4 | Which SMS provider, and who pays for messages? | Stage 7 | Each school buys credit; choose the provider after comparing prices |
| 5 | One WhatsApp number for Athena, or one per school? | Stage 7 | One per school, because families know their school. Each needs Meta's verification |
| 6 | May leaders read conversations between teachers and guardians? | Stage 7 | Only after a report, with a reason, and it is logged |
| 7 | When do we move to the paid Workers plan? | First real school | Before real learner or staff data goes in |
| 8 | How long may a device work without contact? | Stage 1 | Decided: 7 days. Changing it per school is not built |
| 9 | May sensitive records (salaries, health, safeguarding) be on devices? | Stage 1 | Only on devices an administrator approves |
| 10 | Own sync code, or an existing library? | Stage 1 | Decided: own sync code, with Dexie for the browser database |

## 19. Not planned

Full online teaching like Moodle, holding customers' money, tax advice, own hardware, and special versions for one
customer. We connect to existing products instead ([vision](../product/vision-and-scope.md)).
