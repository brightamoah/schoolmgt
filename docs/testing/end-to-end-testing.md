# End-to-end testing guide

> **Status:** Accepted · **Owner:** Engineering · **Updated:** 2026-12-30
>
> A manual run through every built feature, in the order a real school would use them. Each step says
> what to do and what you should see. Allow about two hours for the whole run.

To test a pre-school, senior high school, university or any other type, continue with
[Testing each type of school](school-types.md): nine ready-made schools with their Excel files and the results to
expect.

There is no automated browser suite yet. The unit tests cover the rules (grading, attendance,
permissions, colours); this guide covers everything between the database and the screen.

Commands are for **Bash** (Git Bash on Windows), from the repository root. They do not work in
PowerShell. Keep the single quotes around connection strings, and put no spaces around `=`. A value set
with `export` lasts until you close that terminal.

## 1. Prepare a safe test database

Do not test on a database you care about: these steps create people, marks and a second school.

1. In Neon, create a **branch** of the database (Branches → New branch) and name it `e2e`. You can
   delete it afterwards.
2. Apply all migrations with the **owner** role and the **direct** URL (no `-pooler` in the host).
   Replace `neondb` if your database has another name:

   ```bash
   export DATABASE_URL='postgres://OWNER:PASSWORD@DIRECT_HOST/neondb?sslmode=require'
   ```

   ```bash
   pnpm db:migrate
   ```

3. Seed the demo school. The seed refuses remote databases unless you allow it:

   ```bash
   ATHENA_ALLOW_SEED=1 pnpm db:seed
   ```

4. Make sure the runtime role can use every schema. Run this in the Neon SQL editor **on the `e2e`
   branch** (create the role first if the branch does not have it):

   ```sql
   -- create role athena_app login password '<strong password>' nosuperuser nobypassrls;
   grant usage on schema tenant, identity, notification, academic, student, attendance, assessment, billing, admissions, scheduling, communication to athena_app;
   grant select, insert, update, delete on all tables in schema
     tenant, identity, notification, academic, student, attendance, assessment, billing, admissions, scheduling, communication to athena_app;
   grant usage on schema platform to athena_app;
   grant select, insert, update, delete on all tables in schema platform to athena_app;
   revoke update, delete on platform.events from athena_app;
   revoke update, delete on academic.applied_changes from athena_app;
   grant usage on schema audit to athena_app;
   grant select, insert on all tables in schema audit to athena_app;
   ```

5. Prove that schools are isolated, using the **runtime** role:

   ```bash
   export DATABASE_URL='postgres://athena_app:PASSWORD@HOST/neondb?sslmode=require'
   ```

   ```bash
   pnpm db:rls-check
   ```

   **Expect:** every line says `PASS`, ending with "Tenant isolation works for this role." Then clear the
   variable so later commands do not use it by accident:

   ```bash
   unset DATABASE_URL
   ```

6. In the `.env` of `services/tenant`, `services/identity`, `services/academic` and
   `services/notification`, set `NITRO_DATABASE_URL` to the **`athena_app`** URL.

7. In `services/identity/.env`, set `NITRO_TWO_FACTOR_ENCRYPTION_KEY` to a value from the command below.
   Keep it: accounts with two-step sign-in cannot sign in if it changes.

   ```bash
   openssl rand -base64 32
   ```

> If the services connect as `neondb_owner`, everything appears to work but row-level security is
> bypassed, so the isolation tests in section 14 prove nothing.

## 2. Automated checks

```bash
pnpm lint
```

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm i18n:check
```

On a PC with little free memory, run one package at a time:

```bash
pnpm exec turbo run typecheck --concurrency=1
```

**Expect:** all four finish without errors.

## 3. Start the system

```bash
pnpm dev
```

In a second terminal, check each service:

```bash
for p in {3001..3008}; do curl -s -m 20 -o /dev/null -w "$p %{http_code}\n" "http://localhost:$p/health"; done
```

**Expect:** 200 from ports 3001–3008; `000` means that service is not running. Port 3000 is the portal: open
<http://akoma.localhost:3000> instead.

**Emails in local development.** Without a mail server, the notification service prints each message in the
`pnpm dev` terminal. Search the output for `dev log transport`; the `text` field contains the link to
open. The invitation and Settings › Email then say that the email was not sent.

To receive real emails, put the values of your mail server in `NITRO_DEFAULT_SMTP_*` and `NITRO_DEFAULT_MAIL_FROM_EMAIL`
in `services/notification/.env`, and restart `pnpm dev`. Made-up addresses such as `teacher@akoma.localhost` are still
only printed. Every other address then really gets its email, so use addresses you own.

### Test accounts

Use one browser profile (or private window) per person so the sessions do not mix.

| Person | Role | Created in |
|---|---|---|
| `admin@akoma.localhost` | Tenant administrator | Seed. Password `ChangeMe123!`, or `ATHENA_SEED_ADMIN_PASSWORD` if you set it |
| `registrar@akoma.localhost` | Registrar | Section 6 |
| `teacher@akoma.localhost` | Teacher | Section 6 |
| `auditor@akoma.localhost` | Auditor | Section 6 |

## 4. Sign-in and account security

| # | Do | Expect |
|---|---|---|
| 4.1 | Open `/dashboard` signed out | Sent to the sign-in page |
| 4.2 | Sign in with a wrong password | One general error that does not say whether the email exists |
| 4.3 | Try 11 sign-ins within one minute | "Too many attempts. Wait a minute and try again." |
| 4.4 | Wait a minute, sign in as the admin | Dashboard opens |
| 4.5 | Sign out, use **Forgot password**, open the link from the terminal, set a new password | You can sign in with the new password only |
| 4.6 | Open the same reset link again | Refused: a link works once |
| 4.7 | Sign up as a new person, open the verification link | Account works after verification, and shows no admin menus |
| 4.8 | Sign in on two browsers, then Settings › Security › sign out other devices | The other browser is signed out on its next page load |

Two-step sign-in (you need an authenticator app on your phone):

| # | Do | Expect |
|---|---|---|
| 4.T1 | Settings › Security › Two-step sign-in › **Turn on**; scan the picture and enter the code | Ten recovery codes show once; save them |
| 4.T2 | Sign out and sign in | After the password, a code is asked for |
| 4.T3 | Enter a wrong code five times | You have to start again with the password |
| 4.T4 | Sign in with a recovery code, then try the same one again | Works once only |
| 4.T5 | As an admin, People › a member who uses it › **Reset two-step sign-in** | They sign in with the password alone |

Signed-in people and guest pages:

| # | Do this | Expect |
|---|---|---|
| 4.G1 | While signed in, open `/auth/login`, `/auth/signup` and `/auth/forgot-password` | The dashboard (the Family page for a guardian) |
| 4.G2 | Sign in, then press the browser's Back button | You do not return to the sign-in page |
| 4.G3 | Sign out, then press Back | The sign-in page; no school data shows |
| 4.G4 | Open `http://athena.localhost:3000` and press **Sign in** | "Find your school"; no school's name or logo shows |
| 4.G5 | There, enter `akoma`, then `akoma.localhost`, then the school's ID | Each opens Akoma's sign-in page |
| 4.G6 | Enter a school that does not exist | A message under the field; you stay on the page |
| 4.G7 | Open `http://athena.localhost:3000/auth/login?tid=akoma`, then the same with `?tid=nosuch` | Akoma's sign-in page; then "Find your school" with the message |
| 4.G8 | Open `http://nosuch.localhost:3000` | A page saying there is no school at this address, with a button to find yours |

## 5. Set up the school

Follow the dashboard checklist; it uses the same order as the menu.

| # | Do | Expect |
|---|---|---|
| 5.1 | Settings › Institution: change the name and time zone (`Africa/Accra`); save | The new name appears in the sidebar |
| 5.1a | Upload a logo (it saves at once) | It appears in the sidebar, and on the sign-in page in a private window |
| 5.1b | In a private window open `http://akoma.localhost:3000/api/branding/logo` | Not found: the address alone shows nothing |
| 5.1c | Rename a `.txt` or `.svg` file to `.png` and upload it | Refused |
| 5.1d | Settings › Schools › Edit: open Currency and type `cedi`, then `kenya` | GHS, then KES, each with its flag |
| 5.1e | Open Country and type `gh`, then clear it and type `XK` | Ghana comes first; any country is found by name or by its two letters |
| 5.1f | With Ghana chosen, open Region, then type a name that is not in the list | Ghana's 16 regions; **Use "…"** accepts your own |
| 5.2 | Under "Your school colour", type `#002147` | "Closest match: Blue", and the portal previews blue |
| 5.3 | Save, then open the sign-in page in a private window | It uses the school's colour |
| 5.4 | Settings › Schools › add a school. Choose a basic school with the Ghanaian system | The wizard proposes levels such as Creche, Nursery, KG, Primary and JHS |
| 5.4a | Academics › Levels: drag a level by its grip; then focus a grip and press the up or down arrow | The order changes at once and is still there after reloading |
| 5.5 | In the Wording step, rename a level; create the school | Your wording is used across the portal |
| 5.6 | Add a second school (senior high) | A school switcher appears; each school has its own levels and years |
| 5.7 | Academics › Calendar: create the year with three terms, a 2-week break after the first and a 1-week break after the second, and make it current | The form suggests dates for each term; the list shows exactly 2 weeks and 1 week |
| 5.7c | In the same form, type another start date for a term, then set the break back to what it was | The break follows the date, and the date follows the break |
| 5.7d | Choose **Edit** on the year, delete the second term, choose **Add period**, then save | The term returns between the others; the question before saving names the deleted term |
| 5.7e | Delete every term of a planned year, then choose **Plan them now** | The form opens with terms and breaks filled in |
| 5.7f | Plan the next academic year | It starts with the vacation after this year's last term, which can be changed |
| 5.7a | Edit a term so it starts the Monday after the one before | You are asked whether to plan them without a break |
| 5.7b | Shorten the last term so it ends before the year does | The year card says the dates differ and offers **Use the term dates** |
| 5.8 | Try to add a term that overlaps another, or falls outside the year | Refused, naming the other term or the year and its dates |
| 5.8a | Delete a term that has lessons on the timetable, from its menu and in the year's form | Refused both times, saying that lessons on the timetable still use it |
| 5.9 | Academics › Subjects: add Mathematics and English | Both listed |
| 5.9a | Add another subject and open its department | Departments you used come first, then common ones; you can still type your own |
| 5.10 | Academics › Classes: add "JHS 1 A" with a capacity of 4 | Class listed for the current year |
| 5.11 | Academics › Houses: add one house | Available on learner forms |

### Set up from Excel

Do this with a new test school, or save nothing: the preview already shows everything.

| # | Do | Expect |
|---|---|---|
| 5.12 | School setup › Set up from Excel: download the template | One file: "Start here", a sheet for each list and Learners, filled with what the school has |
| 5.13 | Add a level "Basic 9 Test" on Levels, then open the level list on Classes | The new level is in the list; a level that does not exist is refused by Excel |
| 5.13b | On Years, type `26/12/2026` in an empty date cell, then a word in another | The date is kept as day/month/year; Excel refuses the word. Excel online offers a calendar on a double click |
| 5.13d | On School, open Currency, Country and Time zone | Each is a dropdown; a file from before with `GHS` and `GH` still works |
| 5.13c | Change a cell that was filled in from Athena, then an empty cell in the same row | Nothing is grey. Excel refuses the first and accepts the second |
| 5.14 | Add a class of that level, a class with a space in its code, and rename one level. Choose the file | One new level, one updated, one new class; the code with a space needs fixing. Classes with the old level name are fine |
| 5.15 | Save | A confirmation with the counts, progress, then "Saved" beside each row; the row that needs fixing is left out |
| 5.16 | Choose the same file again | "No changes" for everything that was saved |
| 5.16a | Add two people to "Staff to invite": leave **Schools** empty for one, choose another school for the other | Both are invited; editing each invitation (People › Invitations) shows the right school |
| 5.17 | Add someone to "Staff to invite", switch the invitations off, and save | No email goes out |
| 5.18 | With learners in the file, choose "Continue with learners" | The learner preview, with the new classes |
| 5.19 | Academics › Subjects › Import from Excel, with your own spreadsheet that has the same headings | Only subjects, in the same preview |
| 5.20 | As the teacher, open `/setup` | Sent back to the dashboard |

## 6. People and permissions

| # | Do | Expect |
|---|---|---|
| 6.1 | People › Invitations › Invite people: fill three rows (registrar, teacher, auditor) and send them together | The form closes at once with one message; three pending invitations, and three emails in the terminal shortly after |
| 6.2 | Open each link in its own browser and set a password | Each person reaches a dashboard with only their menus |
| 6.3 | Open a used link again | Refused |
| 6.4 | Invite someone, revoke it, then open the link | Refused |
| 6.1a | Without a mail server, look at the new invitations | After a few seconds each one says "The email was not sent" with the reason |
| 6.1b | With a mail server set up, invite an address you own | "The email is on its way" disappears after a few seconds, and the email arrives |
| 6.1c | In an organisation with several schools, invite one person to one school, one to two schools and one to all | The email and the page behind its link name that school, both schools, and the organisation |
| 6.1d | Choose **Resend** in the menu of one invitation | You are asked first; the button shows it is working, a message says it was sent, and the invitation says "The email is on its way" |
| 6.1e | With invitations whose email was not sent, choose **Resend unsent** | The number on the button matches the invitations with a problem. All get a new email, and the button disappears once they are sent. One sent less than a minute ago is listed as refused |
| 6.4a | Invite someone with a wrong email address, then choose **Edit** in the invitation's menu and correct it | A new email goes to the corrected address and its link works. The link in the first email is refused; "Show accepted and revoked" lists the first invitation as revoked |
| 6.4b | Edit an invitation and use the address of a member | Refused with the reason; the invitation stays as it was |
| 6.5 | As admin, try to change your own role | Not possible |
| 6.6 | Academics › Classes: assign the teacher to JHS 1 A | Teacher shown on the class |
| 6.7 | As the teacher, type `/settings/institution` in the address bar | Blocked |
| 6.8 | As the auditor, open Learners and Attendance | Can view; no add, edit or save buttons |
| 6.9 | Disable the auditor, then reload the auditor's browser | Access ends |
| 6.9a | Invite two people, one of whom is already a member | One is invited; the other is listed with the reason and stays in the form |

### Your own roles

| # | Do | Expect |
|---|---|---|
| 6.10 | People › Roles: create "Fees desk" with permission to see fees and record payments | Seeing learners is switched on with it, because fees need it |
| 6.11 | Give "Fees desk" to the teacher, then reload the teacher's browser within a minute | Fees appears in the menu; the teacher can still take registers |
| 6.12 | Take "Record payments" out of the role | The teacher sees fees but no **Record payment** button |
| 6.13 | Change the default Teacher role, then use **Restore defaults** | The role is marked **Changed**, then returns to normal |
| 6.14 | Give the registrar permission to manage roles, then as the registrar try to give out access the registrar does not have | Refused |
| 6.15 | As the registrar, try to change the administrator | Refused |
| 6.16 | Delete "Fees desk" | The teacher loses Fees and keeps everything else |

### Subject teachers

| # | Do | Expect |
|---|---|---|
| 6.17 | Academics › Classes: make a second teacher the Mathematics teacher of JHS 1 A | Shown as a subject teacher |
| 6.18 | As that teacher, open Assessment | Can enter Mathematics marks for JHS 1 A only |
| 6.19 | Academics › Teachers: add two members of staff and choose the subjects they can teach | Both are listed with their subjects |
| 6.20 | Open the teacher list of a lesson in Schedule › Timetables | Only teachers: first those of the class, then those who can teach the subject; no accountant or driver |
| 6.21 | Academics › Levels: open Basic 4 and JHS 1 | "Who teaches" is a class teacher for Basic 4 and subject teachers for JHS 1; both can be changed |
| 6.22 | As the class teacher of Basic 4, then of JHS 1 A, open Assessment | Every subject for Basic 4; for JHS 1 A only their own subjects and those nobody was given |
| 6.23 | Remove a teacher who still has lessons | Refused, naming what they still teach |

## 7. Learners, guardians and enrolment

Sign in as the **registrar**.

| # | Do | Expect |
|---|---|---|
| 7.1 | Add four learners: Ama, Kofi, Esi, Yaw | Each gets a profile and an admission number |
| 7.2 | Add a guardian to Ama with phone `024 123 4567` | Accepted and stored as `+233241234567` |
| 7.3 | Add the same phone to Kofi | The existing guardian is offered, so siblings share one record |
| 7.4 | Enter an invalid phone | Refused with an example of a valid one |
| 7.5 | Enrol all four in JHS 1 A | Roster shows 4 |
| 7.6 | Add and enrol a fifth learner | Warned that the class is full; needs an explicit override |
| 7.7 | Try to enrol Ama in a second class in the same year | Refused; you can move her instead |
| 7.8 | Add a health note to Ama, then open her profile as the teacher | The teacher does not see the health note |
| 7.9 | As the registrar, add a photo with the camera button on Ama's profile | It is cropped to a square and shows on the profile, the learners list and the class roster |
| 7.9a | Open Ama's profile on a wide screen, then on a phone | Beside her details: attendance, latest results, what is owed and her guardians, each opening its tab. On a phone they come below |
| 7.10 | Copy the photo's address and open it in a private window | Refused: the address alone gives nothing away |
| 7.11 | Choose a PDF or an SVG as the photo | Refused with a clear message |
| 7.12 | Replace the photo, then remove it | The new one appears at once; after removing, the initials return |

End the fifth learner's enrolment before continuing, so the class has four.

### Import and export

Use a class other than JHS 1 A, so section 9 still finds four learners there.

| # | Do | Expect |
|---|---|---|
| 7.13 | Learners › Import: download the template and add six learners | An Excel file: required headings are coloured, class, house, sex and other set answers are dropdowns, a missing required cell turns red |
| 7.14 | Give two of them the same guardian name and phone, one an unknown class, one no surname, and add a column "Shoe size". Choose the file | Preview: four ready, two need fixing with the reason. "Shoe size" is offered to match or leave out. Nothing is saved yet |
| 7.14a | Give one learner a phone number for guardian 2 and no name | "Guardian 2 has no name. Add one, or clear their other details."; the class still shows |
| 7.15 | Add the ready learners | Progress, then "4 learners added"; the two others can be downloaded with the reason |
| 7.16 | Open the two with the same guardian | One shared guardian record |
| 7.17 | Choose the same file again | Learners with an admission number in the file show "Already here, nothing to change". Those without one are possible duplicates, not added unless you allow it |
| 7.17b | Export the learners, change a phone number and a class, empty a cell, and import the file | Two learners "Will be updated", with what changes. After saving, the empty cell changed nothing and the old class is in the learner's history |
| 7.17a | Give another learner a number that is in use | "A different learner already has this admission number." |
| 7.18 | Copy rows with their headings from Excel and paste them | Same preview |
| 7.19 | Choose a PDF renamed to `.xlsx` | Refused with a clear message |
| 7.20 | Learners › Export this list, with a filter on | An Excel file of the filtered learners with their guardians, without health notes; "Exported learners" in the audit log |
| 7.21 | As the teacher, open `/learners/import` | Sent back to the dashboard |

### ID cards and inviting families

| # | Do | Expect |
|---|---|---|
| 7.22 | Learners › ID cards: choose a class, switch between landscape and portrait, turn details off | The preview follows, and the choices are still there after a reload |
| 7.23 | **Open cards to print**, then **Print** at 100% on A4 | Each card is 85.6 × 54 mm; learners without a photo show initials |
| 7.24 | Scan a QR code while signed in as staff, then in a private window | The learner's record; the sign-in page |
| 7.25 | Tick a few learners in the list and choose **Print ID cards** | Only their cards |
| 7.26 | A learner's page › ID card | The same card, with the learner's current photo |
| 7.27 | Learners › **Invite families**: choose a class | How many guardians can be invited, have no email, or already have access. Each guardian is listed once |
| 7.28 | Send them | The answer comes at once, however many there are. Those refused are listed with the reason; the others get their email shortly after |

## 8. Attendance

Sign in as the **teacher**. Use a weekday that falls inside a term.

| # | Do | Expect |
|---|---|---|
| 8.1 | Attendance › Registers | Only JHS 1 A is listed |
| 8.2 | Mark Ama present, Kofi late, Esi absent; save as a draft | Register shows as a draft |
| 8.3 | Mark Yaw sick; submit | Register submitted. 2 of 4 attended: **50%** |
| 8.4 | Open tomorrow's register | Locked: "This day has not come yet" |
| 8.5 | Change Esi to excused and save | Change history shows the old and new mark |
| 8.6 | Open the register in two tabs, save in one, then the other | Marks of different learners are put together. A learner marked differently in both is shown, and you choose |
| 8.7 | As admin: Attendance › Reports for JHS 1 A | Matches the register; CSV export downloads |
| 8.7a | Choose **All classes** | Every class adds up; the table names each class, and a bar of the chart opens that class. A class teacher only sees their own classes |
| 8.7b | Change the day on Attendance › Registers, or a filter on any list | A skeleton shows until the new data is there, never the old rows. Going back to the first choice shows it at once |
| 8.8 | Open Esi's profile › Attendance | Shows her absence |

## 8a. Registers without internet

Works on staging and with `pnpm dev` (keep it running and turn off the Wi-Fi). Sign in as a teacher who is the class teacher of a
class: only their classes are kept on the device. Wait a few seconds on Attendance before turning the internet off.

| # | Do | Expect |
|---|---|---|
| 1 | Open Attendance, then Settings › Offline, and set a PIN | "A PIN is set" |
| 2 | Turn the internet off, take a register and submit it | "Saved on this device"; the header shows one change waiting |
| 3 | Close the browser, open the site again, enter the PIN | The list of registers opens, and yours is still there |
| 4 | Enter a wrong PIN five times | You have to wait before trying again |
| 5 | Look at the menu | "Works without internet" is at the top; everything else is greyed out below and does not open |
| 6 | Turn the internet on | The change is sent by itself; the register is submitted, once, also in the audit log |
| 7 | Without internet, mark a learner present; with another account mark the same learner absent; reconnect | You are asked which mark is right |
| 8 | Without internet, sign out with a change waiting | You are warned; after signing in again the change is sent |
| 9 | Settings › Offline › Remove from this device | The PIN, registers and marks are gone from this device |

### 8b. Marks and timetable without internet

Step 2 needs an assessment that already exists in a subject you teach. Open the portal with internet for a few seconds first, then turn it off.

| # | Do | Expect |
|---|---|---|
| 1 | Open Assessment | This term's assessments are listed; changing one the school already has needs internet |
| 2 | Open one you never opened before, enter marks and save a draft | "Saved on this device"; the list shows the new progress and "On this device" |
| 3 | Reload and enter the PIN | Your marks are still there |
| 4 | Open Schedule, this week and next week | The timetable is shown |
| 5 | With another account and internet, mark one of the same learners differently and another learner too; then reconnect | You are asked about the first learner only; the other mark is added by itself |
| 6 | Without internet, change a mark of a published assessment | You are asked for a reason; after reconnecting it is in the history |
| 7 | Without internet, enter marks while somebody publishes the class's results; reconnect | The change is refused with the reason, and stays in Settings › Offline until you discard it |
| 8 | Without internet, add an assessment for a class you teach | Its mark sheet opens with the right learners; the list shows "On this device" |
| 9 | Enter marks for it, close the browser, open it again with the PIN, then reconnect | The assessment arrives first and then its marks, each once, also in the audit log |
| 10 | Without internet, add one for a class; with another account archive that class; reconnect | "Not accepted" with the reason; its marks wait. Correct or delete it in the list |
| 11 | Save marks without internet, reconnect and go on typing while they are sent | What you are typing stays |

### 8c. Learners and classes without internet

Sign in as an administrator or registrar and open the portal with internet for a few seconds first. Also try step 1 to 5 on a phone.

| # | Do | Expect |
|---|---|---|
| 1 | Turn the internet off, open Learners, search and filter by class | The current learners are listed; Export and Invite families cannot be used |
| 2 | Open a learner you never opened before | Details and guardians are shown, no health notes unless this device was allowed them; a line says what needs internet |
| 3 | Edit the learner's preferred name and national ID | "Saved on this device"; the page shows the new values |
| 4 | With another account and internet, change the same learner's preferred name and previous school; reconnect the first | You are asked about the preferred name only; the other two changes are both kept |
| 5 | Without internet, add a learner with a guardian and a class | They appear under "Not at the school yet" with "Number follows" |
| 6 | Reconnect | They move into the list with an admission number, once, also in the audit log |
| 7 | Without internet, add a learner with an admission number that is taken; reconnect | "Not accepted" with the reason; Correct opens the form with everything filled in |
| 8 | Open Academics › Classes without internet and open a class | Its learners are listed; nothing can be changed |
| 9 | Sign in as a teacher without `learners.manage` and repeat step 1 | Only learners of the classes they teach |

### 8d. Receiving payments without internet

Sign in as somebody who may receive payments.

| # | Do | Expect |
|---|---|---|
| 1 | With internet, turn on "Keep receipt numbers" in Settings › Offline | "Receipt numbers ready"; 30 numbers left |
| 2 | Turn the internet off, open Payments and record a payment | The amount owed is filled in, with the time it was true. The receipt has its final number and can be printed or saved as PDF |
| 3 | Record a second, equal payment for the same learner | Another receipt number; both wait |
| 4 | Reconnect | Both are recorded once, with the numbers on the receipts; the balance is right |
| 5 | Without internet, add a learner and record a payment for them; reconnect | The learner arrives first, then the payment |
| 6 | Without internet, record a payment; with another account change the receipt format; reconnect | The payment keeps the number on the receipt; the next receipt uses the new format |
| 7 | Turn the numbers off and record a payment without internet | The receipt shows a temporary reference; it gets its number after reconnecting |
| 8 | Open Settings › Numbering | Numbers without a payment are listed with who set them aside |
| 9 | Discard a waiting payment in Settings › Offline | You are warned that the receipt you gave out is not valid without it |

### 8e. Everything else without internet

Sign in as an administrator with internet for a few seconds first. Keep a second account open somewhere else.

| # | Do | Expect |
|---|---|---|
| 1 | Turn the internet off. Move a learner to another class, then change another learner's status | "Saved on this device"; both pages list it under "Not at the school yet" |
| 2 | Change a guardian's occupation, add a second guardian and choose a new photo | All three wait |
| 3 | With the other account, change the same guardian's occupation and address; reconnect | You are asked about the occupation only; the address is kept |
| 4 | Without internet, create an invoice for one learner | It waits on their Fees tab without a number; after reconnecting it has one, once |
| 5 | Without internet, write an announcement and open it again from "Not at the school yet" | You can correct it. "Email guardians now" is not offered |
| 6 | Without internet, enter marks for a class and publish its results; reconnect | The marks arrive first, then the results are published |
| 7 | Open Settings › Offline | "Sent from this device" lists what arrived |
| 8 | Open Fee setup without internet | A notice says that changing something needs a connection |
| 9 | Sign in as a guardian, open Family, turn the internet off and reload | Children, timetable and fees are shown; absences are not |

### 8f. Devices (administrator)

| # | Do | Expect |
|---|---|---|
| 1 | Open People › Devices | Every person's browser with when it was last seen |
| 2 | Allow health notes on your own device, reload Learners, then turn the internet off and open a learner | Health notes are shown, and can only be changed online |
| 3 | Stop health notes, reload with internet, then turn it off again | They are gone |
| 4 | Make a change without internet that the school refuses (a class that was archived meanwhile); reconnect | It is listed under "Changes that were not accepted" as Open; after you correct it, as Corrected |
| 5 | Clear another person's device | They are signed out there. The next time it has internet, nothing is kept on it |

## 9. Assessment and report cards

### Set the rules (admin)

1. Settings › Assessment: add the **WASSCE (A1–F9)** preset and make it the school default.
2. Set two components: **Class score 30%** and **Exam 70%**.
   Try 30% and 60% first: it is refused because the weights must add up to 100.

### Enter marks (teacher)

Create two Mathematics assessments for JHS 1 A in the current term: a class test marked out of 30
(Class score) and an exam marked out of 100 (Exam). Enter and publish these marks:

| Learner | Class test /30 | Exam /100 | Expected total | Expected grade | Position |
|---|---|---|---|---|---|
| Ama | 27 | 90 | 90 | A1 | 1 |
| Kofi | 24 | 70 | 73 | B2 | 2 |
| Yaw | 18 | Exempt | 60 (shown as incomplete) | C4 | 3 |
| Esi | 15 | Absent | 15 | F9 | 4 |

Class average: **59.5**. Positions show only if they are turned on in the settings.

### Check the results

| # | Do | Expect |
|---|---|---|
| 9.1 | Enter 31 out of 30 | Refused |
| 9.2 | Assessment › Results and reports, as admin | Totals, grades and average match the table |
| 9.3 | Publish the results | Status "Published"; the teacher's mark sheets become read-only |
| 9.4 | Open Ama's report card and choose **Download PDF** | One A4 page with the grading key; the text can be selected |
| 9.5 | Reopen, change Kofi's exam to 80 with a reason, publish again | Kofi's total is 80 (A1) and the correction is in the history |
| 9.6 | Edit the grading scheme after publishing | A new version is created; the published card keeps its old grades |
| 9.7 | As the auditor (re-enable them), open Assessment | Can read, cannot change |
| 9.8 | Results and reports › Print report cards, then **Download PDF** | A new tab with every card of the class; the file has one learner per page |
| 9.9 | Do the same as the teacher before the results are published | No button, and the page itself says the results are not published |
| 9.10 | Results and reports › **Publish several**: choose two classes, one without marks | One is published; the other is listed with the reason |

## 9a. Moving to the next year

Needs a year whose last term has ended. Cedar Grove, one of the [ready-made schools](school-types.md), is
made for this. Do this last: it
closes everyone's enrolment in the old year.

| # | Do | Expect |
|---|---|---|
| 9a.1 | Learners › Next year while the last term is still running | It says from which date learners can move; the Move buttons are off |
| 9a.2 | With the term over and a new year without classes, copy the classes | Same names, sizes and rooms; no teachers or learners |
| 9a.3 | Look at the suggestions | Basic 1 Gold goes to Basic 2 Gold; the last level graduates |
| 9a.4 | Choose one by one: let one learner repeat, leave one for later. Move the class | Counts of promoted and repeating; one learner is still to move |
| 9a.5 | Move all classes with one new class too small | The others move; the full one says why and offers to go over the size |
| 9a.6 | Open a promoted and a graduated learner | Old class closed on the last school day, new class from the first day; the graduate has left |
| 9a.7 | Open last year's results | Unchanged |

## 10. Fees and payments

Sign in as the **administrator** (or a bursar).

| # | Do | Expect |
|---|---|---|
| 10.1 | Fees › Fee setup: create Term 1 fees with Tuition 500 for everyone and Boarding 300 for boarders | Saved; nothing is billed yet |
| 10.2 | Choose **Issue invoices** | You see how many learners and the total before you confirm |
| 10.3 | Issue again | Nobody is invoiced twice |
| 10.4 | Record a payment of 200 in cash for Ama | Invoice is **Part paid**; a numbered receipt opens and prints on its own |
| 10.4a | Fees › Payments › Record payment: choose a learner who owes money | The amount owed is filled in; change it and the line below says what stays owed or becomes credit |
| 10.4b | Choose another learner after typing your own amount | Your amount stays |
| 10.4c | Open a receipt and choose **Download PDF** | One A5 page in the school's colour with logo, amount, learner, what was paid for and what is still owed |
| 10.5 | Record 400 more | Invoice is **Paid**; the extra 100 stays as credit (day learner) |
| 10.6 | Give Kofi a discount of 50 with a reason | Balance drops by 50 |
| 10.7 | Reverse Ama's second payment | It stays on record as **Reversed**; the invoice is owed again |
| 10.8 | Cancel an invoice | It stays on record as **Cancelled** and is no longer owed |
| 10.9 | Open the Dashboard | Received and owed amounts match Fees › Overview |
| 10.10 | Fees › Invoices: choose **Export** | A new tab shows every invoice the filter finds in the default design, without cancelled ones |
| 10.11 | Choose **Download PDF**, then **Print** | One invoice per page, white paper even in dark mode and on a phone; Print opens the same file in a new tab |
| 10.12 | Settings › Invoices: try the three layouts, a colour, payment details and a signature line | The preview follows every change |
| 10.12a | Settings › Invoices: change the colours of the paid amount and the outstanding balance, then **Use default** | The preview follows; the defaults are green and red |
| 10.12b | Settings › Numbering: remove the year from the invoice format | It says why that is not possible; choosing "Never start again" solves it |
| 10.12c | Choose a format and a next number, save, then issue an invoice | It gets exactly the number shown as next; older invoices keep theirs |
| 10.12d | Set the next number to one that was already used and save | It is refused and names the number |
| 10.12e | Record a payment, then open Fees › Overview | The new amounts are already there |
| 10.13 | Save, then export one invoice from a learner's account | It uses the new design; the file name starts with the invoice number |
| 10.14 | Choose **Use the default design** and save | Exports look like step 10.10 again |
| 10.15 | Print a receipt and a report card in dark mode | Dark text on white paper |

### Many at once

| # | Do | Expect |
|---|---|---|
| 10.16 | Fees › Invoices › **Issue invoices**: the whole school, then a level, two classes and chosen learners | The number of learners and the total are shown before anything is saved |
| 10.17 | Untick one learner and issue | Everyone else is invoiced |
| 10.18 | Issue the same again | Nobody is invoiced twice |
| 10.19 | Issue a one-off charge such as "Trip, 50" to one class | One invoice each with that line |
| 10.20 | Click an invoice | Its lines, with print, discount, cancel and record payment |
| 10.21 | Tick several invoices: print, discount, cancel | A confirmation first. Invoices that were paid or cancelled are left out, with the reason |
| 10.22 | Fees › Payments: tick several and **Print receipts** | One receipt per page |
| 10.23 | Open `/invoices` without anything after it | The invoices of the current school, not an error |

## 11. Admissions

| # | Do | Expect |
|---|---|---|
| 11.1 | Admissions › Intakes: create an intake for JHS 1 with 1 place, status **Open**, dates around today | Marked **Taking applications** |
| 11.2 | In a private window open `/admissions/apply` and send an application with your email | A reference and a private link; the email is printed in the terminal |
| 11.3 | Send the same child again | Refused: already applied |
| 11.4 | Send a second child | Accepted |
| 11.5 | As staff, offer the first child a place with an answer-by date and a message | The family's private page shows the offer and the message, never the internal note |
| 11.6 | Offer the second child a place | Refused because the level is full, unless you choose to go over |
| 11.7 | On the private page, accept the offer | Status becomes **Accepted** |
| 11.8 | As staff, choose **Enrol as learner** and pick JHS 1 A | A learner with an admission number, guardian and class |
| 11.9 | Open `/admissions/track` without the part after `#`, or change one letter of it | No application is shown |
| 11.9a | Tick several applications, **Decide together**, offer a place | Those that cannot be offered one are left out; a full level is refused with the reason |
| 11.10 | Close the intake | The public form says applications are closed |

## 12. Family access

| # | Do | Expect |
|---|---|---|
| 12.1 | On Ama's profile › Guardians choose **Give portal access** | An invitation is sent to the guardian |
| 12.2 | Accept it in a private window and sign in | Lands on **Family**, with no staff menus |
| 12.3 | Look at Results before and after publishing a term (section 9) | Nothing at first, not even remarks; then the report card |
| 12.4 | Look at Attendance and Fees | Same totals as staff see, without staff notes. Fees show only to the primary contact and fee payers |
| 12.5 | Put another learner's id from a staff address in `/api/family/learners/<id>` | Not found |
| 12.5a | Export an invoice from the Fees tab as the primary contact | The invoice opens in the school's design |
| 12.5b | Look at the page as a guardian who is not the primary contact or a fee payer | The learner's photo shows; there are no fees and nothing to export |
| 12.6 | Give Kofi himself access from the learner menu | He sees his own results and attendance, no fees |
| 12.7 | Give access to a guardian whose email belongs to a teacher | Linked at once; the teacher gets a **Family** menu item |
| 12.8 | Choose **Remove portal access** | The family page is empty on the next load |

## 12a. Schedule

| # | Do | Expect |
|---|---|---|
| 12a.1 | Schedule › School day: choose **Start with a common day**, adjust and save | Periods and breaks in time order |
| 12a.2 | Make two periods overlap | An error under the period; you cannot save |
| 12a.3 | Timetables: pick a term and class, click a cell and add a subject, teacher and room | The lesson shows in the grid |
| 12a.3a | Choose several days and times for one subject, then add another subject | Each lesson is marked "Not saved" and a bar counts the changes |
| 12a.3b | Reload, then **Save changes** | The changes are still there after the reload; all are saved together, or none with the clash named |
| 12a.3c | Choose **Days down**, then reload and open Week and Family › Schedule | Days are rows and periods run across the top, everywhere and after the reload. Adding a lesson works the same. **Days across** switches back; phones always show one day |
| 12a.3d | Drag a subject from the list into the week, then drag a lesson to another time | Both are marked "Not saved"; nothing changes for others until you save |
| 12a.3e | Drag a lesson to a time when its teacher has another class | It goes back, and you are told why |
| 12a.3f | On a phone hold a lesson and drag it; on a keyboard use Shift and an arrow key | The lesson moves |
| 12a.4 | Give the same teacher (then the same room) a lesson in another class at that time | Refused, naming the clash |
| 12a.5 | Look at Schedule as that teacher before and after you **publish** | Nothing at first, then the lessons |
| 12a.6 | Activities: add one for staff only, one for families, and one that repeats weekly | Each shows on the right days |
| 12a.7 | Open Family › Schedule as a guardian | Only the child's class and family activities, not the staff one |
| 12a.1a | School day: change the duration of the second period, then its start with the clock button, then its end | The other two fields follow, and every later period and break moves along without overlaps |
| 12a.1b | Schedule › Timetables: choose the second class, open another page and come back; then reload | The same class is still chosen |
| 12a.8 | Compare a subject in Week, Timetables and Family › Schedule | The same colour everywhere |
| 12a.9 | Open Week during school hours | Today is highlighted and the current period is marked **Now** |
| 12a.10 | Add, change and delete an activity | Each toast has a title and a short description; the delete button is red, its toast is not |
| 12a.10a | Open Activities in a new school in Ghana | The year's public holidays are there already, in green with a palm tree |
| 12a.10a2 | Delete one, move another to the next day, then reload | They stay as you left them |
| 12a.10a3 | **Add announced holidays**, give Eid al-Fitr a date | Only holidays without a fixed date are listed; adding it twice adds nothing |
| 12a.10b | Open Week for a week with a holiday, and one during a vacation | Holiday, weekend and vacation days are marked, with an icon and no lessons |
| 12a.11 | Switch to French and save something | The toast is in French |

## 12a-2. Confirmations and instant changes

| # | Do | Expect |
|---|---|---|
| 12a-2.1 | Edit a subject and save | A dialog asks first; **Cancel** keeps the form open with your changes |
| 12a-2.2 | Delete a subject no class uses | A red dialog with **Cancel** selected; the row disappears at once |
| 12a-2.3 | Delete a subject a class uses | The row comes back and a toast says why |
| 12a-2.4 | Record a payment | The dialog shows the amount and method before anything is saved |
| 12a-2.5 | Change marks, then open another page | A dialog asks whether to leave without saving |
| 12a-2.6 | Settings › Assessment | Each scheme is a card with a 0–100 scale; choosing it opens every grade in a side panel |
| 12a-2.7 | Open a list with more than 10 entries, such as Subjects | "Showing 1–10 of …" with page buttons; clicking a column title sorts |
| 12a-2.8 | Stop one service and open a page that uses it | A calm message says what could not be loaded, with **Try again** |
| 12a-2.9 | Learners: type a name in the search | The list narrows at once, without waiting |
| 12a-2.10 | A school with more than 200 learners: go to page 8, then 11 | Page 11 opens at once; the Network tab shows `page=2` was asked for on page 8 |
| 12a-2.11 | Open Learners, edit a learner on their page, go back to the list | The list shows the change without a refresh |
| 12a-2.12 | People › Members: open someone who is not a teacher | The first opening already shows their own role |

## 12b. Organogram

| # | Do | Expect |
|---|---|---|
| 12b.1 | Organogram: **Use a starter structure**, or add a first position | It shows in the **Directory** view |
| 12b.2 | Add positions that report to it and choose who holds them | Folders open and close; empty positions say "Vacant" |
| 12b.3 | Switch to **Tree**, zoom, and drag a position onto another | It moves with everyone below it |
| 12b.4 | Drag a manager onto someone below them | Refused |
| 12b.5 | Look as a teacher | You can read it but not change it |

## 12c. Audit log

| # | Do | Expect |
|---|---|---|
| 12c.1 | Change a role, a mark and a payment, then open Audit log | Each has who, what and when |
| 12c.2 | Filter by person, area and dates; export | The file matches the filter; the export is recorded too |
| 12c.3 | Open `/audit` as a teacher | Refused |
| 12c.4 | On the test branch as the owner, run `delete from audit.events;` | Refused by the database |

## 12d. Talking to families

Use addresses you own: these steps send real emails when mail is set up.

| # | Do | Expect |
|---|---|---|
| 12d.1 | Announcements › New announcement, for one class, with "Email guardians now" | It is in the list, and guardians of that class get one email; after a refresh the card says how many were emailed |
| 12d.2 | Open the menu of the same announcement | "Email guardians" is gone |
| 12d.3 | Sign in as a guardian of that class, then of another | Only the first sees it on the family page |
| 12d.4 | Family page › Attendance › Report an absence for today | It shows "Waiting" |
| 12d.5 | Attendance › Absence requests: open it and approve | The guardian gets an email; the request shows "Approved" |
| 12d.6 | Open today's register of that class | The learner is already marked, with "Approved absence" |
| 12d.7 | Settings › Attendance: turn on "Tell guardians about absences", then submit a register with an absent learner | The main contact gets one email |
| 12d.8 | On a public holiday, or after adding a holiday for today in Schedule, open a class whose register was not taken yet | It cannot be taken, and the page says it is a holiday |
| 12d.9 | Fees › Invoices: choose unpaid invoices, Send reminder, then again | Emails arrive once; the second time says no reminders were sent |
| 12d.9a | Fees › Invoices: open an invoice, choose **Email**, add a message and send | First how many emails go out. The email greets the guardian by name in bold, says what it is for, then gives a short summary: amount owed, due date, learner, class, invoice number, total and paid. The fees themselves are only in the PDF. The invoice is attached as a PDF in the school's design, with its logo |
| 12d.9b | Tick several invoices and choose **Email**; then clear them, filter by class and choose **Email all** | Only the ticked ones, then everything the filter finds. Cancelled invoices are never sent |
| 12d.9c | The same with a learner whose guardians have no email address | The learner is named before sending and left out |
| 12d.9d | Open the email of a guardian without portal access, then one with it | Only the second has a button that opens the invoice |
| 12d.9e | Fees › Payments: open a payment, choose **Email**, add a message and send | First how many emails go out. The email greets the guardian, shows the amount received and the balance remaining, and has the receipt attached as a PDF |
| 12d.9f | Settings › Invoices: change the layout, a colour and the receipt paper size, save, then send the same receipt again | The attached PDF has the new layout, colour and paper size |
| 12d.9g | Tick several payments and choose **Email receipts**; then clear them, choose dates and a method, and choose **Email all receipts** | Only the ticked ones, then everything the filters find. Reversed payments are never sent |
| 12d.10 | Mark sheet › Import marks: download the class list, fill it in and choose it | The marks are filled in but not saved until you save |
| 12d.11 | Settings › Email › Sent emails | The emails above with their status; click one for its details |
| 12d.12 | After hosting: save a wrong mail server password, invite somebody, then open Sent emails | The invitation is **Waiting** with the reason. Correct the password: it is sent at the next try |

## 12e. Protection around signing in

| # | Do | Expect |
|---|---|---|
| 12e.1 | Enter a wrong password 5 times | Signing in pauses for a minute; resetting the password ends it |
| 12e.2 | Settings › Institution: require two-step sign-in for all staff, then sign in as a teacher without it | Only Security opens until it is set up |
| 12e.3 | As system owner: Schools › a test school › Suspend school | Within a minute its address says no school is available |
| 12e.4 | Open it again | Everyone can sign in as before |

## 13. Dashboard, languages and devices

| # | Do | Expect |
|---|---|---|
| 13.1 | Open the dashboard with the browser's Network tab filtered on `/api/` | One `/api/dashboard` request; all sections appear together |
| 13.2 | Compare the charts with sections 7–8 | 4 learners by level, today's attendance by class. Donuts and pies list each part with its value and percentage |
| 13.2a | Click a bar of learners by level, then a part of learners by sex | The learner list opens with that filter and as many learners as the chart says |
| 13.2b | Fees › Overview: click a part of each chart | A panel lists the invoices or payments; its total is the value in the chart |
| 13.2c | Attendance › Reports: click a part of the donut | The learners with those marks, the most first |
| 13.3 | Stop only the academic service, then reload | Its sections show an error; the rest of the page still works |
| 13.4 | Switch to French and Spanish | Menus, forms and errors are translated |
| 13.5 | Try dark mode and a phone-sized window | Nothing overlaps; the menu becomes a drawer |
| 13.6 | Use only the keyboard on the sign-in page and register | Every control is reachable and shows focus |

Page tools:

| # | Do this | Expect |
|---|---|---|
| 13.T1 | Press the refresh button in the header | The data reloads and the button counts down from 2:00 |
| 13.T2 | Hard refresh (Ctrl+Shift+R) during the countdown | The countdown continues |
| 13.T3 | Open another page | Its refresh button is active: the wait is per page |
| 13.T4 | Change your name in Settings without saving, then refresh with the button | You are asked first; Cancel keeps what you typed |
| 13.T5 | Press Ctrl+K (or `/`), type `invo`, press Enter | The Invoices page opens |
| 13.T6 | Press G, then L | The Learners page opens |
| 13.T7 | Scroll the sidebar menu down and back up | The logo gets shorter but keeps its full width, then returns to full size |

### Adding several entries

| # | Do | Expect |
|---|---|---|
| 13.T8 | **Academics → Subjects → Add**, fill two rows, leave the third empty, select **Add 2** | "2 subjects added"; the empty row is ignored |
| 13.T9 | Add a code that is already in the list | "Already used" under it before saving |
| 13.T9a | Type a code with a space, such as `KG1 A` | "Try KG1-A (no spaces or symbols)" under it; nothing is sent until it is corrected |
| 13.T10 | Copy two columns (code, name) from a spreadsheet and paste into the first code field | One row per line, both columns filled |
| 13.T11 | Repeat with levels, classes, programmes and houses | The same form; classes share one year |
| 13.T11a | Fill two rows, wait for "Draft saved", and reload the page | A notice offers to continue or discard; **Continue** brings both rows back |
| 13.T11b | Sign in as the same person in another browser | The same draft is offered. Another person does not see it |
| 13.T11c | Save the rows | The notice is gone |
| 13.T11d | Click a row in each list (subjects, classes, people, payments, audit log) | Its details or its form open; the row's checkbox and menu still work |

### Sender addresses

| # | Do | Expect |
|---|---|---|
| 13.T12 | **Settings → Email** without your own mail server | No **Sender addresses** section |
| 13.T13 | Save your own mail server, set an Admissions address, then send a test as **Admissions** | The email comes from that address |
| 13.T14 | Choose another main colour in **Settings → Institution**, then ask for a password reset | The email's button and link use that colour |

## 13a. Modules and birthdays

| # | Do | Expect |
|---|---|---|
| 1 | Settings › Modules: switch Fees off and confirm | Fees leaves the menu, the page search, the dashboard and learner profiles |
| 2 | Open `/fees` by its address | "Fees is switched off", with a button to Modules |
| 3 | As a guardian of that school, open Family | No Fees tab |
| 4 | With two schools, work on the other one | It still has Fees |
| 5 | Switch Fees on again | Every invoice and payment is still there |
| 6 | Take a register without internet; switch Attendance off with another account; reconnect | "Not accepted": the school switched this part off |
| 7 | Owner console › Schools › a customer: stop Timetable | Within a minute it is gone in all its schools, and Settings › Modules says it is not included |
| 8 | Create a school of the type Early years | It starts without Timetable and Assessment, and can switch them on |
| 9 | Settings › Profile: fill in your date of birth | Colleagues see the day and month on the dashboard, no year or age |
| 10 | People › Members › a staff member › Date of birth | Saved; it can be emptied again |
| 11 | Dashboard › Birthdays › Whole month, then change the month and choose Learners | Names with class and the age they reach; a name opens the learner |
| 12 | Sign in as somebody without access to learners | Only staff birthdays |

## 13b. Arranging the dashboard

| # | Do | Expect |
|---|---|---|
| 1 | Dashboard › Arrange: drag Birthdays beside Attendance trend, then move a card with the arrow keys on its handle | It stays where you put it |
| 1a | Change the width of a card, then Undo and Redo (or Ctrl+Z and Ctrl+Y) | The width changes, returns and changes again |
| 1b | On a phone: Arrange, swipe over a card, then hold a card for a moment and drag it | The swipe scrolls the page; the drag moves the card |
| 1c | With more than ten classes, look at Today by class and Attendance › Reports, also on a phone | Every bar has its name, slanted where there is little room |
| 2 | Hide Readiness, choose Done and reload | The order is kept and Readiness is gone; on another computer too |
| 3 | Arrange › Readiness under "Hidden cards", then Normal order | It returns; then everything is as it was at first |
| 4 | Sign in as a colleague | Their dashboard has its own order |

## 13c. Roles per school

Needs two schools, and a teacher who belongs to both.

| # | Do | Expect |
|---|---|---|
| 1 | People › Roles: make a role "Cashier" that may see fees and record payments | – |
| 2 | Give it to the teacher and choose only school A under "Cashier counts in" | Saved; opening the form again shows school A |
| 3 | As the teacher, work on school A | Fees is in the menu |
| 4 | Choose school B | Fees is gone; `/fees` says "Not in this school" |
| 5 | With B chosen, open the address of an invoice of B | Refused |
| 6 | As somebody who may manage people only in A, try to give a role that counts in B | Refused |

## 13d. Requests and approvals

Set up the organogram first: a head teacher, and a teacher below them.

| # | Do | Expect |
|---|---|---|
| 1 | Settings › Requests: add "Transport" with an amount, step 1 "Their manager", step 2 the bursar from 500 | Listed with its steps |
| 2 | As the teacher, send one for 200 | The head teacher gets an email with a button |
| 3 | As the head teacher, open "To decide" and approve | Approved at once; the teacher gets an email |
| 4 | Send one for 800 and approve the first step | It waits for the bursar, who gets an email |
| 5 | Decline without a comment, then with one | Only possible with a comment; the teacher reads it |
| 6 | As the head teacher, send a request | It goes to who they report to; with nobody above them it is refused and says which step |
| 7 | "While I'm away": choose a colleague for today; send another request | The colleague gets the email too, and can decide |
| 8 | Without internet, send a request, close the browser, open it with the PIN and reconnect | It arrives once |
| 9 | Take back a waiting request | Nobody can decide it any more |
| 10 | Delete "Transport" | It is switched off, because it was used; its requests stay |
| 11 | Two people of the same step decide at the same moment | The second is told that it was settled |

## 14. Security between schools

Create a second school account on the **test branch**, as the owner role, in the Neon SQL editor:

```sql
do $$
declare
  v_tenant uuid := uuidv7();
  v_user uuid := uuidv7();
begin
  perform set_config('app.tenant_id', v_tenant::text, true);
  insert into tenant.tenants (id, slug, name, status, timezone)
    values (v_tenant, 'adom', 'Adom International School', 'active', 'Africa/Accra');
  insert into tenant.domains (tenant_id, host, is_primary, verified_at)
    values (v_tenant, 'adom.localhost', true, now());
  insert into identity.users (id, email, password_hash, name, status, email_verified_at)
    values (v_user, 'admin@adom.localhost', '!', 'Adom Administrator', 'active', now());
  insert into identity.memberships (tenant_id, user_id, role, status)
    values (v_tenant, v_user, 'tenant_admin', 'active');
end $$;
```

`'!'` is not a valid password hash, so nobody can sign in until the admin uses **Forgot password** at
<http://adom.localhost:3000/auth/forgot-password>.

| # | Do | Expect |
|---|---|---|
| 14.1 | Sign in at `adom.localhost:3000` | Empty school; no Akoma data anywhere |
| 14.2 | Use Akoma's admin account at `adom.localhost:3000` | Sign-in refused |
| 14.3 | While signed in to Adom, open `/learners/<id>` with an id copied from Akoma | Not found |
| 14.4 | Call a service without the internal token (below) | `401` |
| 14.5 | Call the portal API signed out (below) | `401` |

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:3008/internal/v1/dashboard"
```

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://akoma.localhost:3000/api/dashboard"
```

### The owner console and new schools

Add yourself as an owner on the **test branch** with the SQL in the hosting guide, 6.2, using an inbox you can open.
The console is at `http://console.localhost:3000`, and the system's own address is `http://athena.localhost:3000`.

| # | Do | Expect |
|---|---|---|
| 14.6 | Signed in as the Akoma administrator, open `akoma.localhost:3000/console/schools` | "Page not found"; the menu has nothing about other schools |
| 14.7 | Open the console and sign in with the Akoma administrator's email and password | Refused |
| 14.8 | Choose **First time here, or forgot your password?** and enter your email | An email with a link; the link opens a page to choose a password |
| 14.9 | Sign in, scan the code and enter the six digits | Ten recovery codes, then **Requests** |
| 14.10 | On the system's address open **Find your school**, then ask for a school with your own email | "Check your email"; nothing under **Requests** yet |
| 14.11 | Open the link in that email and confirm | The request appears under **Requests**, and you get an email about it |
| 14.12 | Open it, choose **Review and approve**, and change the short name to `akoma` | Refused: another school uses it; the request stays |
| 14.13 | Approve it with a free short name | "School created"; the invitation arrives. Accept it and sign in: an empty school |
| 14.14 | Send another request and decline it with a reason | The person gets an email with that reason |
| 14.15 | **Schools → Create school** with the short name `console`, then a free one | Refused as reserved; then created |
| 14.16 | **Team → Add person** with a wrong code, then the right one | Refused; then an email goes to the new person |
| 14.17 | Sign in as that member | Requests and Schools only; `/console/team` returns to Requests |
| 14.18 | Remove the member while they are signed in | Their next click shows the sign-in page |
| 14.19 | Leave the console alone for 31 minutes, then click something | You are asked to sign in again |
| 14.20 | **Activity** | Everything above, with who and when |

### Several schools in one account

The services must connect as `athena_app` (section 1). As `neondb_owner` a member limited to some schools gets an error
on purpose, because that role ignores the rules that keep schools apart.

As Akoma's tenant administrator, add a second school (**Settings → Schools**) with a level, a class and a learner.

| # | Do | Expect |
|---|---|---|
| 14.6 | Look at the header | A school menu. With one school there is none |
| 14.7 | Change the school on Learners, Fees and Timetable | Each page shows the chosen school, also after a refresh |
| 14.8 | Open a learner, then change the school | The list of learners of the other school |
| 14.9 | Type in a form, then change the school | You are asked before your typing is lost |
| 14.10 | On the dashboard choose **All schools** | Totals, charts and a table of all schools; other pages do not offer it |
| 14.11 | Select a school in that table | Its own dashboard |
| 14.12 | **People → Members → Change role** for a teacher: keep only the first school | Saved; the table shows the school |
| 14.13 | Sign in as that teacher | No school menu, and nothing of the second school anywhere |
| 14.14 | As the teacher, open `/learners/<id>` of a learner in the second school | Not found |
| 14.15 | Give an administrator only the first school, and sign in as them | No organisation, email or audit pages; roles can be read, not changed |
| 14.16 | As that administrator, invite somebody | Only their own school can be given |
| 14.17 | Sign in as a guardian with a child in each school | Both children on the Family page |

## 15. When something fails

| Symptom | Likely cause |
|---|---|
| `relation "assessment…" does not exist` or a 502 on Assessment | The latest migrations are not applied to the database the services use |
| Signing in to the console fails and the identity log says `platform.operators` does not exist | Run `pnpm db:migrate` as the owner role |
| `permission denied for schema …` | Grants in 1.4 are missing |
| 500 "NITRO_INTERNAL_SERVICE_TOKEN is required" | A `.env` is missing the token, or the service was not restarted |
| `401 INTERNAL_AUTH_REQUIRED` | The portal's and services' tokens differ |
| A teacher sees no classes | The teacher is not assigned to a class (6.6) |
| Two-step sign-in cannot be turned on | `NITRO_TWO_FACTOR_ENCRYPTION_KEY` is missing in `services/identity/.env` (1.7) |
| "No institution is available at this address" | The host has no row in `tenant.domains` |

Record each failure with the step number, the account used, the page address, and the error lines from
the `pnpm dev` terminal.

## 16. After hosting: production-only checks

These cannot be tested locally. Run them on the hosted staging site first.

| # | Do | Expect |
|---|---|---|
| 16.1 | Settings › Email: send a test message | Arrives in a real inbox, not in spam |
| 16.2 | Forgot password and an invitation | Emails arrive; links start with `https://` and the school's own address |
| 16.3 | Repeat 4.3 | Still limited: the Cloudflare rate limiter is working |
| 16.4 | Check the session cookie in the browser | `Secure`, `HttpOnly`, and no `Domain` value |
| 16.5 | Repeat section 14 with two real hostnames | Same results |
| 16.6 | Fees › Invoices › **Export**, and Export on a learner's Fees tab | The invoices open in a new tab, also after pressing F5 |
| 16.7 | Run `pnpm db:rls-check` with the production runtime role | All `PASS` |

## 17. Not built yet, so not tested here

Online payments, application documents and fees, automatic timetables, substitutions, SMS, a school's own
domain and removing a school. The full list is in the
[action checklist](../plans/delivery/action-checklist.md).
