# Testing each type of school

> **Status:** Accepted · **Owner:** Engineering · **Updated:** 2026-12-27
>
> Nine ready-made schools, one for each type Athena supports, and the steps to test them. The
> [end-to-end testing guide](end-to-end-testing.md) tests every feature in depth on one school; this one
> proves that the features work for every kind of school.

| You need | Where |
|---|---|
| The Excel files | [test-data](test-data/) |
| What each school should show: counts, marks, grades, invoice totals | [test-data/README.md](test-data/README.md) |

Commands are for **Bash** (Git Bash on Windows), from the repository root.

## 1. Create the nine empty schools

Use the test database of the [end-to-end guide, section 1](end-to-end-testing.md#1-prepare-a-safe-test-database),
with all migrations applied. Never do this on production.

1. Point the seed at the **test branch**, with the **owner** role:

   ```bash
   export DATABASE_URL='postgres://OWNER:PASSWORD@DIRECT_HOST/neondb?sslmode=require'
   ```

2. Create Akoma and the nine schools:

   ```bash
   ATHENA_ALLOW_SEED=1 pnpm db:seed --samples
   ```

   **Expect:** ten lines, each with an address and an administrator. Running it again changes nothing.

3. Clear the variable:

   ```bash
   unset DATABASE_URL
   ```

4. Start the system with `pnpm dev`.

The administrator of each school is `admin@<short name>.localhost`, for example `admin@nhyira.localhost`. The
password is `ChangeMe123!`, or `ATHENA_SEED_ADMIN_PASSWORD` if you set it. Addresses ending in
`.localhost` work in Chrome, Edge and Firefox without any setup.

## 2. Load a school

Do this once for each school. It takes about three minutes.

| # | Do | Expect |
|---|---|---|
| 2.1 | Open the school's address and sign in as its administrator | An empty school |
| 2.2 | School setup › Set up from Excel: choose the school's file | Every row is new and nothing needs fixing. The counts match "Rows in the file" |
| 2.3 | Save, and send the four invitations | "Saved" beside every row. The emails are printed in the `pnpm dev` terminal, not sent |
| 2.4 | Choose **Continue with learners** and add them | The number of learners in the list of expected results |
| 2.5 | Open Learners › Import and choose the same file again | "Already here, nothing to change" for every learner |
| 2.6 | Academics › Classes: assign the teacher to the class named under "Marks" | The teacher shows on the class |
| 2.7 | In a private window, open the teacher's invitation link from the terminal and set a password | The teacher sees only that class |

> On a hosted site, switch the invitations off in 2.3: the addresses do not exist, and emails that
> bounce harm your sender's reputation.

## 3. Test the school

Do these seven steps in every school. The numbers to compare with are in the
[expected results](test-data/README.md).

| # | Do | Expect |
|---|---|---|
| 3.1 | Look at the menu, Academics and Learners | The school's own words, for example "Learning areas" and "Rooms" in the pre-school |
| 3.2 | Academics › Calendar | The terms, semesters, session or intakes of the file, with day-first dates |
| 3.3 | As the administrator, Attendance › Registers: take the register for the class and day given | The percentage given. (Teachers can go back only as many days as Settings › Attendance allows) |
| 3.4 | Settings › Assessment: add the grading scheme given, make it the default and set the two components | The weights add up to 100 |
| 3.5 | As the teacher, create one assessment for each component in the period given, then enter and publish the marks | Refused above the highest mark |
| 3.6 | As the administrator, open Results and reports, publish, and open the first learner's report card | Totals, grades, positions and class average as given |
| 3.7 | Fees › Fee setup: create the fees given for the current period and choose **Issue invoices** | The number of learners and the total given, in the school's currency, before you confirm |

For Cedar Grove, take the register and enter the marks in **2025/26**, before you do section 4.3.

## 4. What only some types show

### 4.1 Little Adinkra: pre-school

| # | Do | Expect |
|---|---|---|
| 4.1.1 | Open Academics › Calendar | One session for the whole year, and no message about missing vacations |
| 4.1.2 | Add a learner to **Sunbirds** who was born this year | Accepted: creche has no lowest age |
| 4.1.3 | Print a report card | Proficiency levels such as HP and P instead of number grades |

### 4.2 Nhyira: basic school

| # | Do | Expect |
|---|---|---|
| 4.2.1 | Settings › Assessment: add **Standards-based (HP–E)** and choose it for Basic 1–6 | JHS keeps BECE grades 1–9; primary classes use HP–E |
| 4.2.2 | Add one more learner to **JHS 1 A** | Warned that the class is full: it has 8 places and 8 learners |
| 4.2.3 | Learners › Import: choose [learners-with-mistakes.xlsx](test-data/learners-with-mistakes.xlsx) | Each line as in the list of expected results |
| 4.2.4 | Save the lines that are ready | One learner added and one updated; the others can be downloaded with the reason |
| 4.2.5 | Look at the classes of each campus | KG 2 A at Tafo, the others at Adum |

### 4.3 Cedar Grove: primary school, and the next year

Do sections 2 and 3 first. This closes everyone's place in the old year.

| # | Do | Expect |
|---|---|---|
| 4.3.1 | Learners › Next year | 2025/26 has ended and 2026/27 has no classes yet |
| 4.3.2 | Copy the classes | The same four classes in 2026/27, without learners |
| 4.3.3 | Look at the suggestions | Reception goes to Year 1, Year 5 to Year 6, and Year 6 leaves |
| 4.3.4 | Look at Year 1 Acacia | Its learners need a Year 2 class, which does not exist: add one and come back |
| 4.3.5 | Move everyone, letting one learner repeat | Counts of moved, repeating and leaving |
| 4.3.6 | Academics › Calendar: make 2026/27 the current year | The dashboard and registers use the new classes |
| 4.3.7 | Open the 2025/26 results again | Unchanged |

### 4.4 Mount Odwira: senior high school

| # | Do | Expect |
|---|---|---|
| 4.4.1 | Open Academics › Programmes and Classes | Five programmes; each class belongs to one |
| 4.4.2 | Issue the fees | Day students are billed tuition only; the 14 boarders also pay boarding |
| 4.4.3 | Filter Learners by house, then print the ID cards of one house's learners | Only those learners |
| 4.4.4 | Schedule › Timetables: add Physics for 1 Science A, switch to **Days down** and print | A readable landscape page |

### 4.5 Eko Heights: combined school

| # | Do | Expect |
|---|---|---|
| 4.5.1 | Look at Academics › Levels | Nursery 1 to SSS 3 in one list, in order |
| 4.5.2 | Add a guardian with the phone number `0803 123 4567` | Stored as `+2348031234567`, not as a Ghanaian number |
| 4.5.3 | Open an invoice | Amounts in naira |
| 4.5.4 | Issue a one-off charge to the level SSS 3 only | Four invoices |

### 4.6 Sankofa: technical school

| # | Do | Expect |
|---|---|---|
| 4.6.1 | Look at the marks of the fourth learner | "Incomplete" for the written exam, and the total is marked as incomplete |
| 4.6.2 | Change the weights to 60 and 30 | Refused: they must add up to 100 |

### 4.7 Baobab: French-speaking college

| # | Do | Expect |
|---|---|---|
| 4.7.1 | Switch the page to French and look at every menu | French words, and names such as "Affoué Traoré" with their accents |
| 4.7.2 | Open an invoice | Whole francs, without decimals |
| 4.7.3 | Add a guardian with the phone number `07 00 00 10 01` | Stored as `+2250700001001`, with its first zero |
| 4.7.4 | Set up from Excel, with the page in French: choose the same file | Read as before: nothing needs fixing |

### 4.8 Adansi: university

| # | Do | Expect |
|---|---|---|
| 4.8.1 | Academics › Subjects and courses | Course codes with credits, such as CS101 with 3 |
| 4.8.2 | Open a student without a guardian | The page works; nothing says a guardian is required |
| 4.8.3 | Settings › Assessment: open the **GPA 4.0** scheme | Each grade has its grade point. Report cards show the grade only: a GPA is [not built yet](#8-not-built-yet) |
| 4.8.4 | Learners › Invite families | Only the 8 guardians are counted |

### 4.9 Kente Digital: training provider

| # | Do | Expect |
|---|---|---|
| 4.9.1 | Academics › Levels | None, and the cohorts still work |
| 4.9.2 | Look at the calendar | Three intakes; the September one has ended |
| 4.9.3 | Learners: add a learner straight into **Marketing Jan 2027** | The learner joins the cohort |
| 4.9.4 | Admissions › Intakes: try to create an intake | There is no level to choose: admissions [need levels](#8-not-built-yet) for now |

## 5. Schools stay apart

| # | Do | Expect |
|---|---|---|
| 5.1 | Sign in at `nhyira.localhost:3000` with Baobab's administrator | Refused |
| 5.2 | Open a learner of Nhyira, copy the end of the address, and open it at Baobab as its administrator | Not found |
| 5.3 | Search for "Mensah" at Baobab | Nobody from the Ghanaian schools |
| 5.4 | Give two schools different main colours in Settings › Institution | Each keeps its own, also on its sign-in page |

## 6. Keep a record

| School | Loaded (2) | Tested (3) | Special (4) | Problems |
|---|---|---|---|---|
| Little Adinkra, pre-school | | | | |
| Nhyira, basic | | | | |
| Cedar Grove, primary | | | | |
| Mount Odwira, secondary | | | | |
| Eko Heights, combined | | | | |
| Sankofa, technical | | | | |
| Baobab, college | | | | |
| Adansi, university | | | | |
| Kente Digital, training | | | | |

Short of time? Nhyira, Mount Odwira, Cedar Grove and Baobab together cover terms and semesters, programmes,
boarding, the next year, and another language and currency.

To start again, reset the Neon test branch from its parent and repeat section 1.

## 7. Change the test data

The files and expected results are made from `apps/portal/test/sampleSchools/data.ts`. After changing it, run:

```bash
pnpm samples
```

This writes the files and checks each one with the same rules as the import. `pnpm test` fails when a file is out
of date, or when a change to the import would refuse one of these schools.

## 8. Not built yet

- Grade points and a GPA on report cards, and credits counted towards a degree (university, college).
- Online applications for a cohort: an admissions intake needs a level, and a training provider may have none.
- Registers know weekends, not holidays or the gap between two terms or intakes: they can be opened on those days.
- A certificate at the end of a course (training, technical).

The full list is in the [action checklist](../plans/delivery/action-checklist.md).
