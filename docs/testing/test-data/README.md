# Test schools: what to expect

> Made by `pnpm samples` from `apps/portal/test/sampleSchools/data.ts`. Change it there, not here.

One invented school for each type Athena supports. How to load and test them is in the
[school types guide](../school-types.md). Every person, phone number and address is
made up, and emails end in `.localhost` or `example.com`, so nothing reaches anyone.

| # | School | Type | Education system | Calendar | Currency |
| --- | --- | --- | --- | --- | --- |
| 1 | [Little Adinkra Pre-School](little-adinkra.xlsx) | Pre-school (creche, nursery, KG) | Ghana (GES) | Year-round | GHS |
| 2 | [Nhyira Basic School](nhyira.xlsx) | Basic school (creche to JHS) | Ghana (GES) | Terms | GHS |
| 3 | [Cedar Grove Primary School](cedar-grove.xlsx) | Primary school | British or Cambridge | Terms | KES |
| 4 | [Mount Odwira Senior High School](mount-odwira.xlsx) | Secondary or senior high school | Ghana (GES) | Semesters | GHS |
| 5 | [Eko Heights School](eko-heights.xlsx) | Combined school (creche to SHS, K–12) | Nigeria | Terms | NGN |
| 6 | [Sankofa Technical Institute](sankofa-tech.xlsx) | Technical and vocational | Ghana (GES) | Semesters | GHS |
| 7 | [Collège Supérieur Baobab](baobab.xlsx) | College | Francophone | Semesters | XOF |
| 8 | [Adansi University of Applied Sciences](adansi.xlsx) | University | Ghana (GES) | Semesters | GHS |
| 9 | [Kente Digital Academy](kente-digital.xlsx) | Training provider | Ghana (GES) | Rolling intakes | GHS |

## 1. Little Adinkra Pre-School

**Type:** Pre-school (creche, nursery, KG) · **Address:** <http://little-adinkra.localhost:3000> · **File:** [little-adinkra.xlsx](little-adinkra.xlsx)

What this one is for:

- One all-year session instead of terms.
- Age groups and rooms instead of levels and classes.
- Learning areas instead of subjects, graded by proficiency rather than exams.

**Rows in the file:** campuses 1, academic years 1, terms 1, levels 5, subjects 4, classes 5, staff to invite 4. **After the learners:** 26 learners, 25 guardians.

| Class | Learners |
| --- | --- |
| Sunbirds | 4 |
| Tortoises | 5 |
| Butterflies | 5 |
| Little Lions | 6 |
| Eagles | 6 |

**Register:** Eagles on 07/12/2026. Mark Ama Osei absent, Kofi Ofori late and everyone else present: 5 of 6 attended, **83.3%**.

**Marks:** Numeracy, Eagles, Full year. Grading: **Standards-based (HP–E)**. Components: Daily work 50% and Project 50%.

| Learner | Daily work /20 | Project /10 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ama Osei | 18 | 9 | 90 | HP | 1 |
| Kofi Ofori | 15 | 7 | 72.5 | P | 2 |
| Efua Owusu | 12 | 6 | 60 | AP | 3 |
| Kwame Tetteh | 9 | Exempt | 45 (incomplete) | D | 4 |

Class average: **66.9**. Leave the other learners of the class without marks.

**Fees:** GHS 1,200.00 for everyone. Issued to the whole school: 26 invoices, **GHS 31,200.00** in total.

## 2. Nhyira Basic School

**Type:** Basic school (creche to JHS) · **Address:** <http://nhyira.localhost:3000> · **File:** [nhyira.xlsx](nhyira.xlsx)

What this one is for:

- Creche to JHS with Ghana's three terms.
- Two campuses, and two streams of one level.
- BECE grades for JHS and standards-based grades for primary, in one school.

**Rows in the file:** campuses 2, academic years 1, terms 3, levels 14, subjects 9, houses 2, classes 6, staff to invite 4. **After the learners:** 36 learners, 35 guardians.

| Class | Learners |
| --- | --- |
| KG 2 A | 4 |
| Basic 1 A | 6 |
| Basic 6 A | 6 |
| JHS 1 A | 8 |
| JHS 1 B | 6 |
| JHS 3 A | 6 |

**Register:** JHS 1 A on 07/12/2026. Mark Serwaa Quaye absent, Ebo Darko late and everyone else present: 7 of 8 attended, **87.5%**.

**Marks:** Mathematics, JHS 1 A, Term 1. Grading: **BECE (1–9)**. Components: Class score 50% and Exam 50%.

| Learner | Class score /40 | Exam /100 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Serwaa Quaye | 36 | 82 | 86 | 1 | 1 |
| Ebo Darko | 30 | 65 | 70 | 2 | 2 |
| Afia Mensah | 22 | Exempt | 55 (incomplete) | 5 | 3 |
| Nii Asante | 18 | Absent | 22.5 | 9 | 4 |

Class average: **58.4**. Leave the other learners of the class without marks.

**Fees:** GHS 850.00 for everyone. Issued to the whole school: 36 invoices, **GHS 30,600.00** in total.

## 3. Cedar Grove Primary School

**Type:** Primary school · **Address:** <http://cedar-grove.localhost:3000> · **File:** [cedar-grove.xlsx](cedar-grove.xlsx)

What this one is for:

- British system: Reception and Year 1–6, in Kenyan shillings and Nairobi time.
- Last year has ended and next year has no classes, so it is the school for "Next year".
- Kenyan phone numbers.

**Rows in the file:** campuses 1, academic years 2, terms 6, levels 7, subjects 6, houses 2, classes 4, staff to invite 4. **After the learners:** 23 learners, 22 guardians.

| Class | Learners |
| --- | --- |
| Reception Acacia | 5 |
| Year 1 Acacia | 6 |
| Year 5 Acacia | 6 |
| Year 6 Acacia | 6 |

**Register:** Year 5 Acacia on 08/06/2026. Mark Juma Odhiambo absent, Mumbi Hassan late and everyone else present: 5 of 6 attended, **83.3%**.

**Marks:** Science, Year 5 Acacia, Summer. Grading: **Letter grades (A–F)**. Components: Coursework 40% and Exam 60%.

| Learner | Coursework /25 | Exam /80 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Juma Odhiambo | 23 | 70 | 89.3 | A | 1 |
| Mumbi Hassan | 19 | 58 | 73.9 | B | 2 |
| Baraka Mutua | 15 | 44 | 57 | D | 3 |
| Amani Karanja | 10 | Absent | 16 | F | 4 |

Class average: **59.1**. Leave the other learners of the class without marks.

**Fees:** KES 65,000.00 for everyone. Issued to the whole school: 23 invoices, **KES 1,495,000.00** in total.

## 4. Mount Odwira Senior High School

**Type:** Secondary or senior high school · **Address:** <http://mount-odwira.localhost:3000> · **File:** [mount-odwira.xlsx](mount-odwira.xlsx)

What this one is for:

- Senior high school with two semesters.
- Programmes such as General Science, and classes that belong to one.
- Boarders and day students, with houses.

**Rows in the file:** campuses 1, academic years 1, terms 2, levels 3, programmes 5, subjects 12, houses 3, classes 4, staff to invite 4. **After the learners:** 28 learners, 27 guardians, 14 boarders.

| Class | Learners |
| --- | --- |
| 1 Science A | 8 |
| 1 Arts A | 8 |
| 2 Business A | 6 |
| 3 Science A | 6 |

**Register:** 1 Science A on 07/12/2026. Mark Ama Owusu absent, Kofi Tetteh late and everyone else present: 7 of 8 attended, **87.5%**.

**Marks:** Core Mathematics, 1 Science A, Semester 1. Grading: **WASSCE (A1–F9)**. Components: Class score 30% and Exam 70%.

| Learner | Class score /30 | Exam /100 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ama Owusu | 27 | 90 | 90 | A1 | 1 |
| Kofi Tetteh | 24 | 70 | 73 | B2 | 2 |
| Efua Agyeman | 18 | Exempt | 60 (incomplete) | C4 | 3 |
| Kwame Lamptey | 15 | Absent | 15 | F9 | 4 |

Class average: **59.5**. Leave the other learners of the class without marks.

**Fees:** GHS 600.00 for everyone and GHS 900.00 for boarders. Issued to the whole school: 28 invoices, **GHS 29,400.00** in total.

## 5. Eko Heights School

**Type:** Combined school (creche to SHS, K–12) · **Address:** <http://eko-heights.localhost:3000> · **File:** [eko-heights.xlsx](eko-heights.xlsx)

What this one is for:

- Nursery to SSS 3 in one school, on the Nigerian system.
- Arms such as Gold and Blue, two campuses, boarders in the upper school.
- Naira, Lagos time and Nigerian phone numbers.

**Rows in the file:** campuses 2, academic years 1, terms 3, levels 14, programmes 3, subjects 8, houses 2, classes 6, staff to invite 4. **After the learners:** 30 learners, 29 guardians, 10 boarders.

| Class | Learners |
| --- | --- |
| Nursery 2 Gold | 4 |
| Primary 1 Gold | 5 |
| Primary 6 Blue | 5 |
| JSS 1 Gold | 6 |
| SSS 1 Science | 6 |
| SSS 3 Commercial | 4 |

**Register:** SSS 1 Science on 07/12/2026. Mark Ngozi Eze absent, Emeka Okonkwo late and everyone else present: 5 of 6 attended, **83.3%**.

**Marks:** Physics, SSS 1 Science, First Term. Grading: **WASSCE (A1–F9)**. Components: Continuous assessment 40% and Exam 60%.

| Learner | Continuous assessment /40 | Exam /60 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ngozi Eze | 35 | 48 | 83 | A1 | 1 |
| Emeka Okonkwo | 30 | 38 | 68 | B3 | 2 |
| Funke Adeyemi | 26 | 30 | 56 | C5 | 3 |
| Tunde Balogun | 12 | 15 | 27 | F9 | 4 |

Class average: **58.5**. Leave the other learners of the class without marks.

**Fees:** NGN 250,000.00 for everyone and NGN 180,000.00 for boarders. Issued to the whole school: 30 invoices, **NGN 9,300,000.00** in total.

## 6. Sankofa Technical Institute

**Type:** Technical and vocational · **Address:** <http://sankofa-tech.localhost:3000> · **File:** [sankofa-tech.xlsx](sankofa-tech.xlsx)

What this one is for:

- Trades as programmes, with modules instead of subjects.
- Practical work weighs more than the written exam.
- Learners who board in halls.

**Rows in the file:** campuses 1, academic years 1, terms 2, levels 3, programmes 3, subjects 6, houses 2, classes 3, staff to invite 4. **After the learners:** 21 learners, 20 guardians, 7 boarders.

| Class | Learners |
| --- | --- |
| Welding 1 | 8 |
| Electrical 1 | 7 |
| Fashion 2 | 6 |

**Register:** Welding 1 on 07/12/2026. Mark Ama Owusu absent, Kofi Tetteh late and everyone else present: 7 of 8 attended, **87.5%**.

**Marks:** Arc Welding, Welding 1, Semester 1. Grading: **Letter grades (A–F)**. Components: Practical 70% and Written exam 30%.

| Learner | Practical /50 | Written exam /100 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ama Owusu | 46 | 74 | 86.6 | A | 1 |
| Kofi Tetteh | 40 | 60 | 74 | B | 2 |
| Efua Agyeman | 31 | 55 | 59.9 | D | 3 |
| Kwame Lamptey | 20 | Incomplete | 28 | F | 4 |

Class average: **62.1**. Leave the other learners of the class without marks.

**Fees:** GHS 700.00 for everyone and GHS 650.00 for boarders. Issued to the whole school: 21 invoices, **GHS 19,250.00** in total.

## 7. Collège Supérieur Baobab

**Type:** College · **Address:** <http://baobab.localhost:3000> · **File:** [baobab.xlsx](baobab.xlsx)

What this one is for:

- French as the school's language, with accents in names.
- CFA francs, which have no cents.
- Ivorian phone numbers, which keep their first zero.

**Rows in the file:** campuses 1, academic years 1, terms 2, levels 2, programmes 2, subjects 5, classes 3, staff to invite 4. **After the learners:** 20 learners, 5 guardians.

| Class | Learners |
| --- | --- |
| CG 1 A | 7 |
| INFO 1 A | 8 |
| CG 2 A | 5 |

**Register:** INFO 1 A on 07/12/2026. Mark Jean-Marc Koné absent, Affoué Traoré late and everyone else present: 7 of 8 attended, **87.5%**.

**Marks:** Algorithmique, INFO 1 A, Semestre 1. Grading: **Letter grades (A–F)**. Components: Contrôle continu 40% and Examen 60%.

| Learner | Contrôle continu /20 | Examen /20 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Jean-Marc Koné | 17 | 16 | 82 | A | 1 |
| Affoué Traoré | 14 | 15 | 73 | B | 2 |
| Kouamé Bamba | 12 | 9 | 51 | D | 3 |
| Fatou Aka | 8 | Absent | 16 | F | 4 |

Class average: **55.5**. Leave the other learners of the class without marks.

**Fees:** F CFA 350,000 for everyone. Issued to the whole school: 20 invoices, **F CFA 7,000,000** in total.

## 8. Adansi University of Applied Sciences

**Type:** University · **Address:** <http://adansi.localhost:3000> · **File:** [adansi.xlsx](adansi.xlsx)

What this one is for:

- Level 100–400 and degree programmes with credits.
- Course codes with a credit value, and a 4.0 grade-point scale.
- Adult students, most without a guardian on record, some in halls.

**Rows in the file:** campuses 2, academic years 1, terms 2, levels 4, programmes 3, subjects 6, houses 2, classes 4, staff to invite 4. **After the learners:** 30 learners, 8 guardians, 15 boarders.

| Class | Learners |
| --- | --- |
| CS 100 A | 10 |
| CS 200 A | 6 |
| Nursing 100 A | 8 |
| BBA 100 A | 6 |

**Register:** CS 100 A on 07/12/2026. Mark Ama Owusu absent, Kofi Tetteh late and everyone else present: 9 of 10 attended, **90%**.

**Marks:** Introduction to Programming, CS 100 A, Semester 1. Grading: **GPA 4.0**. Components: Coursework 40% and Final exam 60%.

| Learner | Coursework /40 | Final exam /100 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ama Owusu | 36 | 85 | 87 | A (4) | 1 |
| Kofi Tetteh | 30 | 76 | 75.6 | B+ (3.5) | 2 |
| Efua Agyeman | 27 | 61 | 63.6 | C (2) | 3 |
| Kwame Lamptey | 20 | 38 | 42.8 | F (0) | 4 |

Class average: **67.3**. Leave the other learners of the class without marks.

**Fees:** GHS 4,200.00 for everyone and GHS 1,500.00 for boarders. Issued to the whole school: 30 invoices, **GHS 148,500.00** in total.

## 9. Kente Digital Academy

**Type:** Training provider · **Address:** <http://kente-digital.localhost:3000> · **File:** [kente-digital.xlsx](kente-digital.xlsx)

What this one is for:

- Rolling intakes instead of terms.
- Cohorts on short courses, with no levels at all.
- Working adults, who are their own contact.

**Rows in the file:** campuses 1, academic years 1, terms 3, programmes 3, subjects 5, classes 3, staff to invite 4. **After the learners:** 20 learners, 4 guardians.

| Class | Learners |
| --- | --- |
| Web Sept 2026 | 8 |
| Data Sept 2026 | 7 |
| Marketing Jan 2027 | 5 |

**Register:** Web Sept 2026 on 16/11/2026. Mark Ama Owusu absent, Kofi Tetteh late and everyone else present: 7 of 8 attended, **87.5%**.

**Marks:** JavaScript, Web Sept 2026, September intake. Grading: **Letter grades (A–F)**. Components: Project 80% and Quiz 20%.

| Learner | Project /100 | Quiz /10 | Total | Grade | Position |
| --- | --- | --- | --- | --- | --- |
| Ama Owusu | 88 | 9 | 88.4 | A | 1 |
| Kofi Tetteh | 74 | 7 | 73.2 | B | 2 |
| Efua Agyeman | 58 | 6 | 58.4 | D | 3 |
| Kwame Lamptey | Incomplete | 5 | 10 | F | 4 |

Class average: **57.5**. Leave the other learners of the class without marks.

**Fees:** GHS 3,500.00 for everyone. Issued to the whole school: 20 invoices, **GHS 70,000.00** in total.

## A file with mistakes

[learners-with-mistakes.xlsx](learners-with-mistakes.xlsx) is for **Nhyira Basic School**, after its own learners are in. Choose it
at Learners › Import:

| Line | Learner | Expect |
| --- | --- | --- |
| 6 | Ama Owusu | Already here, nothing to change |
| 7 | Kofi Tetteh | Will be updated: the guardian's phone number |
| 8 | Adwoa Addai | Ready to add |
| 9 | Kwesi | Needs fixing: the surname is missing |
| 10 | Esi Addai | Needs fixing: there is no such class |
| 11 | Kwaku Addai | Needs fixing: born after joining the school |
| 12 | Araba Addai | Needs fixing: the guardian's phone number is not valid |
| 13 | Fiifi Addai | Needs fixing: a different learner has this admission number |
