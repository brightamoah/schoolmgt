/* eslint-disable antfu/reasonable-newline -- one row per line, like the sheets it fills */
import type { MarkFlag } from "@athena/contracts";
import type { SetupKey } from "../../app/utils/setupSheets";

/**
 * One invented school for each type Athena supports, for testing by hand. Every name, phone number
 * and address is made up; emails end in `.localhost` or `example.com`, so nothing reaches anyone.
 */

type Cells = Record<string, string>;
type Mark = number | MarkFlag;

export interface SampleSchool {
  /** The short name and address: `<slug>.localhost`. */
  slug: string;
  /** What only this type of school shows. */
  covers: string[];
  sheets: Partial<Record<SetupKey, Cells[]>> & { school: [Cells] };
  /** How many learners each class gets, by class name. */
  learners: Record<string, number>;
  /** Ages of learners by class name, on the first day of school. */
  ages: Record<string, number>;
  names: keyof typeof people;
  /** Every n-th learner boards; 0 for a day school. */
  boarders: number;
  /** A school day in the past, inside a term. */
  registerDay: string;
  marks: {
    className: string;
    course: string;
    term: string;
    preset: "ghana_wassce" | "ghana_bece" | "ghana_standards" | "letter" | "gpa_4";
    components: [first: { name: string; weight: number; max: number }, second: { name: string; weight: number; max: number }];
    /** For the first four learners of the class. */
    given: [Mark, Mark][];
  };
  fees: { tuition: number; boarding: number };
}

/** Rows written as arrays, in the order of `keys`. */
function rows(keys: string, ...values: (string | number)[][]): Cells[] {
  const names = keys.split(" ");
  return values.map(row => Object.fromEntries(row.map((value, index) => [names[index]!, String(value)])));
}

const levels = (...values: (string | number)[][]) => rows("code name stage age_from age_to external_exam", ...values);
const subjects = (...values: (string | number)[][]) => rows("code name department credits", ...values);
const programmes = (...values: (string | number)[][]) => rows("code name award duration_periods credits_required", ...values);
const terms = (...values: (string | number)[][]) => rows("academic_year_id name kind starts_on ends_on", ...values);
const houses = (...values: (string | number)[][]) => rows("code name", ...values);
function classes(year: string, ...values: (string | number)[][]) {
  return rows("code name level_id programme_id campus_id capacity room", ...values).map(row => ({ academic_year_id: year, ...row }));
}

/** The people every school needs to try its permissions with. */
function staff(slug: string, first: string, second: string, registrar: string, bursar: string): Cells[] {
  return rows(
    "name email role institution_ids",
    [first, `teacher@${slug}.localhost`, "teacher", "This school"],
    [second, `teacher2@${slug}.localhost`, "teacher", "This school"],
    [registrar, `registrar@${slug}.localhost`, "registrar", "This school"],
    [bursar, `bursar@${slug}.localhost`, "bursar", "This school"],
  );
}

export const people = {
  ghana: {
    nationality: "GH",
    phone: (n: number) => `024 000 ${String(1000 + n)}`,
    female: ["Ama", "Efua", "Akosua", "Yaa", "Abena", "Adwoa", "Esi", "Araba", "Serwaa", "Afia"],
    male: ["Kofi", "Kwame", "Yaw", "Kojo", "Kwabena", "Kwesi", "Kwaku", "Fiifi", "Ebo", "Nii"],
    last: ["Mensah", "Owusu", "Boateng", "Asante", "Tetteh", "Quaye", "Osei", "Agyeman", "Darko", "Ofori", "Lamptey"],
  },
  nigeria: {
    nationality: "NG",
    phone: (n: number) => `0803 000 ${String(1000 + n)}`,
    female: ["Ngozi", "Funke", "Amina", "Chiamaka", "Bisi", "Zainab", "Ifeoma", "Yetunde", "Halima", "Adaeze"],
    male: ["Emeka", "Tunde", "Musa", "Chinedu", "Segun", "Ibrahim", "Obinna", "Femi", "Sani", "Uche"],
    last: ["Okafor", "Adeyemi", "Bello", "Nwosu", "Balogun", "Abubakar", "Eze", "Ogunleye", "Danjuma", "Okonkwo", "Lawal"],
  },
  kenya: {
    nationality: "KE",
    phone: (n: number) => `0700 00 ${String(1000 + n)}`,
    female: ["Wanjiru", "Achieng", "Njeri", "Halima", "Chebet", "Grace", "Mumbi", "Amani", "Atieno", "Zawadi"],
    male: ["Kamau", "Otieno", "Kiprop", "Brian", "Mwangi", "Juma", "Baraka", "Kibet", "Omondi", "Daudi"],
    last: ["Mwangi", "Odhiambo", "Koech", "Kariuki", "Hassan", "Njoroge", "Wekesa", "Mutua", "Rotich", "Onyango", "Karanja"],
  },
  ivory_coast: {
    nationality: "CI",
    phone: (n: number) => `07 00 00 ${String(1000 + n).replace(/(..)(..)/, "$1 $2")}`,
    female: ["Aya", "Aïcha", "Adjoua", "Mariam", "Affoué", "Fatou", "Akissi", "Chloé", "Awa", "Élise"],
    male: ["Koffi", "Yao", "Ibrahim", "Jean-Marc", "Kouamé", "Moussa", "Serge", "Konan", "Hervé", "Adama"],
    last: ["Kouassi", "Koné", "N'Guessan", "Traoré", "Yapi", "Ouattara", "Bamba", "Gnagne", "Touré", "Aka", "Diabaté"],
  },
};

const ghana = {
  education_system: "ghana",
  currency: "GHS",
  timezone: "Africa/Accra",
  locale: "en",
  country_code: "GH",
};

const Y = "2026/27";
const ghanaTerms = {
  years: rows("name starts_on ends_on is_current", [Y, "2026-09-07", "2027-07-30", "yes"]),
  terms: terms(
    [Y, "Term 1", "term", "2026-09-07", "2026-12-18"],
    [Y, "Term 2", "term", "2027-01-11", "2027-04-02"],
    [Y, "Term 3", "term", "2027-04-26", "2027-07-30"],
  ),
};

export const sampleSchools: SampleSchool[] = [
  {
    slug: "little-adinkra",
    covers: [
      "One all-year session instead of terms",
      "Age groups and rooms instead of levels and classes",
      "Learning areas instead of subjects, graded by proficiency rather than exams",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Little Adinkra Pre-School",
          code: "LAP",
          type: "early_years",
          calendar_structure: "year_round",
          level_term: "age_group",
          group_term: "room",
          subject_term: "learning_area",
          ownership: "private",
          gender_policy: "mixed",
          boarding: "day",
          email: "office@little-adinkra.localhost",
          phone: "030 000 1001",
          address_line1: "4 Sankofa Close",
          city: "Accra",
          region: "Greater Accra",
        },
      ],
      campuses: rows("code name is_main city", ["MAIN", "East Legon", "yes", "Accra"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-09-07", "2027-08-20", "yes"]),
      terms: terms([Y, "Full year", "session", "2026-09-07", "2027-08-20"]),
      levels: levels(
        ["CR", "Creche", "creche", 0, 2],
        ["N1", "Nursery 1", "nursery", 2, 3],
        ["N2", "Nursery 2", "nursery", 3, 4],
        ["KG1", "KG 1", "kindergarten", 4, 5],
        ["KG2", "KG 2", "kindergarten", 5, 6],
      ),
      subjects: subjects(
        ["LANG", "Language and Literacy", "Early learning"],
        ["NUM", "Numeracy", "Early learning"],
        ["CRE", "Creative Arts", "Early learning"],
        ["OWOP", "Our World Our People", "Early learning"],
      ),
      classes: classes(
        Y,
        ["CR-S", "Sunbirds", "Creche", "", "East Legon", 10, "Room 1"],
        ["N1-T", "Tortoises", "Nursery 1", "", "East Legon", 15, "Room 2"],
        ["N2-B", "Butterflies", "Nursery 2", "", "East Legon", 15, "Room 3"],
        ["KG1-L", "Little Lions", "KG 1", "", "East Legon", 20, "Room 4"],
        ["KG2-E", "Eagles", "KG 2", "", "East Legon", 20, "Room 5"],
      ),
      staff: staff("little-adinkra", "Naa Dromo Lartey", "Mabel Ansah", "Comfort Addo", "Ekow Baidoo"),
    },
    learners: { "Sunbirds": 4, "Tortoises": 5, "Butterflies": 5, "Little Lions": 6, "Eagles": 6 },
    ages: { "Sunbirds": 1, "Tortoises": 2, "Butterflies": 3, "Little Lions": 4, "Eagles": 5 },
    names: "ghana",
    boarders: 0,
    registerDay: "2026-12-07",
    marks: {
      className: "Eagles",
      course: "Numeracy",
      term: "Full year",
      preset: "ghana_standards",
      components: [
        { name: "Daily work", weight: 50, max: 20 },
        { name: "Project", weight: 50, max: 10 },
      ],
      given: [[18, 9], [15, 7], [12, 6], [9, "exempt"]],
    },
    fees: { tuition: 1200, boarding: 0 },
  },
  {
    slug: "nhyira",
    covers: [
      "Creche to JHS with Ghana's three terms",
      "Two campuses, and two streams of one level",
      "BECE grades for JHS and standards-based grades for primary, in one school",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Nhyira Basic School",
          code: "NBS",
          type: "basic",
          calendar_structure: "terms",
          level_term: "class",
          group_term: "stream",
          subject_term: "subject",
          ownership: "mission",
          gender_policy: "mixed",
          boarding: "day",
          email: "office@nhyira.localhost",
          phone: "032 000 1002",
          address_line1: "12 Adum Road",
          city: "Kumasi",
          region: "Ashanti",
        },
      ],
      campuses: rows("code name is_main city", ["ADUM", "Adum", "yes", "Kumasi"], ["TAFO", "Tafo", "no", "Kumasi"]),
      ...ghanaTerms,
      levels: levels(
        ["CR", "Creche", "creche", 1, 2],
        ["N1", "Nursery 1", "nursery", 2, 3],
        ["N2", "Nursery 2", "nursery", 3, 4],
        ["KG1", "KG 1", "kindergarten", 4, 5],
        ["KG2", "KG 2", "kindergarten", 5, 6],
        ...[1, 2, 3, 4, 5, 6].map(n => [`B${n}`, `Basic ${n}`, "primary", n + 5, n + 6]),
        ["JHS1", "JHS 1", "lower_secondary", 12, 13],
        ["JHS2", "JHS 2", "lower_secondary", 13, 14],
        ["JHS3", "JHS 3", "lower_secondary", 14, 15, "BECE"],
      ),
      subjects: subjects(
        ["ENG", "English Language", "Languages"],
        ["MATH", "Mathematics", "Mathematics"],
        ["SCI", "Integrated Science", "Science"],
        ["SOC", "Social Studies", "Humanities"],
        ["RME", "Religious and Moral Education", "Humanities"],
        ["TWI", "Asante Twi", "Languages"],
        ["COMP", "Computing", "Science"],
        ["CTECH", "Career Technology", "Technical"],
        ["CAD", "Creative Arts and Design", "Arts"],
      ),
      houses: houses(["RED", "Yaa Asantewaa House"], ["BLUE", "Okomfo Anokye House"]),
      classes: classes(
        Y,
        ["KG2-A", "KG 2 A", "KG 2", "", "Tafo", 25, "T1"],
        ["B1-A", "Basic 1 A", "Basic 1", "", "Adum", 35, "A1"],
        ["B6-A", "Basic 6 A", "Basic 6", "", "Adum", 35, "A6"],
        ["JHS1-A", "JHS 1 A", "JHS 1", "", "Adum", 8, "J1"],
        ["JHS1-B", "JHS 1 B", "JHS 1", "", "Adum", 35, "J2"],
        ["JHS3-A", "JHS 3 A", "JHS 3", "", "Adum", 35, "J3"],
      ),
      staff: staff("nhyira", "Samuel Oppong", "Gifty Amponsah", "Rita Sarpong", "Daniel Antwi"),
    },
    learners: { "KG 2 A": 4, "Basic 1 A": 6, "Basic 6 A": 6, "JHS 1 A": 8, "JHS 1 B": 6, "JHS 3 A": 6 },
    ages: { "KG 2 A": 5, "Basic 1 A": 6, "Basic 6 A": 11, "JHS 1 A": 12, "JHS 1 B": 12, "JHS 3 A": 14 },
    names: "ghana",
    boarders: 0,
    registerDay: "2026-12-07",
    marks: {
      className: "JHS 1 A",
      course: "Mathematics",
      term: "Term 1",
      preset: "ghana_bece",
      components: [
        { name: "Class score", weight: 50, max: 40 },
        { name: "Exam", weight: 50, max: 100 },
      ],
      given: [[36, 82], [30, 65], [22, "exempt"], [18, "absent"]],
    },
    fees: { tuition: 850, boarding: 0 },
  },
  {
    slug: "cedar-grove",
    covers: [
      "British system: Reception and Year 1–6, in Kenyan shillings and Nairobi time",
      "Last year has ended and next year has no classes, so it is the school for \"Next year\"",
      "Kenyan phone numbers",
    ],
    sheets: {
      school: [
        {
          name: "Cedar Grove Primary School",
          code: "CGP",
          type: "primary",
          education_system: "british",
          calendar_structure: "terms",
          currency: "KES",
          timezone: "Africa/Nairobi",
          locale: "en",
          level_term: "year",
          group_term: "class",
          subject_term: "subject",
          ownership: "international",
          gender_policy: "mixed",
          boarding: "day",
          email: "office@cedar-grove.localhost",
          phone: "020 000 1003",
          address_line1: "9 Jacaranda Lane",
          city: "Nairobi",
          country_code: "KE",
        },
      ],
      campuses: rows("code name is_main city", ["MAIN", "Karen", "yes", "Nairobi"]),
      years: rows("name starts_on ends_on is_current", ["2025/26", "2025-09-01", "2026-07-10", "yes"], [Y, "2026-08-31", "2027-07-09", "no"]),
      terms: terms(
        ["2025/26", "Autumn", "term", "2025-09-01", "2025-12-12"],
        ["2025/26", "Spring", "term", "2026-01-05", "2026-03-27"],
        ["2025/26", "Summer", "term", "2026-04-20", "2026-07-10"],
        [Y, "Autumn", "term", "2026-08-31", "2026-12-11"],
        [Y, "Spring", "term", "2027-01-04", "2027-03-25"],
        [Y, "Summer", "term", "2027-04-19", "2027-07-09"],
      ),
      levels: levels(
        ["REC", "Reception", "kindergarten", 4, 5],
        ...[1, 2, 3, 4, 5].map(n => [`Y${n}`, `Year ${n}`, "primary", n + 4, n + 5]),
        ["Y6", "Year 6", "primary", 10, 11, "Checkpoint"],
      ),
      subjects: subjects(
        ["ENG", "English", "Languages"],
        ["MATH", "Mathematics", "Mathematics"],
        ["SCI", "Science", "Science"],
        ["KIS", "Kiswahili", "Languages"],
        ["GP", "Global Perspectives", "Humanities"],
        ["PE", "Physical Education", "Sports"],
      ),
      houses: houses(["KIFARU", "Kifaru House"], ["TWIGA", "Twiga House"]),
      classes: classes(
        "2025/26",
        ["REC-A", "Reception Acacia", "Reception", "", "Karen", 20, "R1"],
        ["Y1-A", "Year 1 Acacia", "Year 1", "", "Karen", 24, "1A"],
        ["Y5-A", "Year 5 Acacia", "Year 5", "", "Karen", 24, "5A"],
        ["Y6-A", "Year 6 Acacia", "Year 6", "", "Karen", 24, "6A"],
      ),
      staff: staff("cedar-grove", "Lucy Wambui", "Peter Kimani", "Joyce Naliaka", "Ali Farah"),
    },
    learners: { "Reception Acacia": 5, "Year 1 Acacia": 6, "Year 5 Acacia": 6, "Year 6 Acacia": 6 },
    ages: { "Reception Acacia": 4, "Year 1 Acacia": 5, "Year 5 Acacia": 9, "Year 6 Acacia": 10 },
    names: "kenya",
    boarders: 0,
    registerDay: "2026-06-08",
    marks: {
      className: "Year 5 Acacia",
      course: "Science",
      term: "Summer",
      preset: "letter",
      components: [
        { name: "Coursework", weight: 40, max: 25 },
        { name: "Exam", weight: 60, max: 80 },
      ],
      given: [[23, 70], [19, 58], [15, 44], [10, "absent"]],
    },
    fees: { tuition: 65000, boarding: 0 },
  },
  {
    slug: "mount-odwira",
    covers: [
      "Senior high school with two semesters",
      "Programmes such as General Science, and classes that belong to one",
      "Boarders and day students, with houses",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Mount Odwira Senior High School",
          code: "MOS",
          type: "secondary",
          calendar_structure: "semesters",
          level_term: "form",
          group_term: "class",
          subject_term: "subject",
          ownership: "public",
          gender_policy: "mixed",
          boarding: "day_and_boarding",
          email: "office@mount-odwira.localhost",
          phone: "034 000 1004",
          address_line1: "1 Hilltop Avenue",
          city: "Koforidua",
          region: "Eastern",
        },
      ],
      campuses: rows("code name is_main city", ["MAIN", "Main campus", "yes", "Koforidua"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-09-07", "2027-07-30", "yes"]),
      terms: terms(
        [Y, "Semester 1", "semester", "2026-09-07", "2027-01-29"],
        [Y, "Semester 2", "semester", "2027-03-01", "2027-07-30"],
      ),
      levels: levels(
        ["SHS1", "SHS 1", "upper_secondary", 15, 16],
        ["SHS2", "SHS 2", "upper_secondary", 16, 17],
        ["SHS3", "SHS 3", "upper_secondary", 17, 18, "WASSCE"],
      ),
      programmes: programmes(
        ["GSCI", "General Science", "WASSCE", 6],
        ["GART", "General Arts", "WASSCE", 6],
        ["BUS", "Business", "WASSCE", 6],
        ["AGR", "Agricultural Science", "WASSCE", 6],
        ["VART", "Visual Arts", "WASSCE", 6],
      ),
      subjects: subjects(
        ["ENG", "English Language", "Core"],
        ["CMATH", "Core Mathematics", "Core"],
        ["ISCI", "Integrated Science", "Core"],
        ["SOC", "Social Studies", "Core"],
        ["EMATH", "Elective Mathematics", "Science"],
        ["PHY", "Physics", "Science"],
        ["CHEM", "Chemistry", "Science"],
        ["BIO", "Biology", "Science"],
        ["LIT", "Literature in English", "Arts"],
        ["GOV", "Government", "Arts"],
        ["FACC", "Financial Accounting", "Business"],
        ["BMGT", "Business Management", "Business"],
      ),
      houses: houses(["AGG", "Aggrey House"], ["NKR", "Nkrumah House"], ["DAN", "Danquah House"]),
      classes: classes(
        Y,
        ["1SCI-A", "1 Science A", "SHS 1", "General Science", "Main campus", 45, "S1"],
        ["1ART-A", "1 Arts A", "SHS 1", "General Arts", "Main campus", 45, "A1"],
        ["2BUS-A", "2 Business A", "SHS 2", "Business", "Main campus", 45, "B2"],
        ["3SCI-A", "3 Science A", "SHS 3", "General Science", "Main campus", 45, "S3"],
      ),
      staff: staff("mount-odwira", "Isaac Tawiah", "Priscilla Donkor", "Gladys Nyarko", "Emmanuel Kusi"),
    },
    learners: { "1 Science A": 8, "1 Arts A": 8, "2 Business A": 6, "3 Science A": 6 },
    ages: { "1 Science A": 15, "1 Arts A": 15, "2 Business A": 16, "3 Science A": 17 },
    names: "ghana",
    boarders: 2,
    registerDay: "2026-12-07",
    marks: {
      className: "1 Science A",
      course: "Core Mathematics",
      term: "Semester 1",
      preset: "ghana_wassce",
      components: [
        { name: "Class score", weight: 30, max: 30 },
        { name: "Exam", weight: 70, max: 100 },
      ],
      given: [[27, 90], [24, 70], [18, "exempt"], [15, "absent"]],
    },
    fees: { tuition: 600, boarding: 900 },
  },
  {
    slug: "eko-heights",
    covers: [
      "Nursery to SSS 3 in one school, on the Nigerian system",
      "Arms such as Gold and Blue, two campuses, boarders in the upper school",
      "Naira, Lagos time and Nigerian phone numbers",
    ],
    sheets: {
      school: [
        {
          name: "Eko Heights School",
          code: "EHS",
          type: "combined",
          education_system: "nigeria",
          calendar_structure: "terms",
          currency: "NGN",
          timezone: "Africa/Lagos",
          locale: "en",
          level_term: "class",
          group_term: "arm",
          subject_term: "subject",
          ownership: "private",
          gender_policy: "mixed",
          boarding: "day_and_boarding",
          email: "office@eko-heights.localhost",
          phone: "0800 000 1005",
          address_line1: "22 Marina Crescent",
          city: "Lagos",
          country_code: "NG",
        },
      ],
      campuses: rows("code name is_main city", ["IKJ", "Ikeja", "yes", "Lagos"], ["LEK", "Lekki", "no", "Lagos"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-09-14", "2027-07-23", "yes"]),
      terms: terms(
        [Y, "First Term", "term", "2026-09-14", "2026-12-11"],
        [Y, "Second Term", "term", "2027-01-11", "2027-04-02"],
        [Y, "Third Term", "term", "2027-04-26", "2027-07-23"],
      ),
      levels: levels(
        ["NUR1", "Nursery 1", "nursery", 3, 4],
        ["NUR2", "Nursery 2", "nursery", 4, 5],
        ...[1, 2, 3, 4, 5].map(n => [`P${n}`, `Primary ${n}`, "primary", n + 5, n + 6]),
        ["P6", "Primary 6", "primary", 11, 12, "Common Entrance"],
        ["JSS1", "JSS 1", "lower_secondary", 12, 13],
        ["JSS2", "JSS 2", "lower_secondary", 13, 14],
        ["JSS3", "JSS 3", "lower_secondary", 14, 15, "BECE"],
        ["SSS1", "SSS 1", "upper_secondary", 15, 16],
        ["SSS2", "SSS 2", "upper_secondary", 16, 17],
        ["SSS3", "SSS 3", "upper_secondary", 17, 18, "WASSCE and NECO"],
      ),
      programmes: programmes(["SCI", "Science", "WASSCE", 9], ["COM", "Commercial", "WASSCE", 9], ["HUM", "Humanities", "WASSCE", 9]),
      subjects: subjects(
        ["ENG", "English Studies", "Languages"],
        ["MTH", "Mathematics", "Mathematics"],
        ["BSC", "Basic Science", "Science"],
        ["CIV", "Civic Education", "Humanities"],
        ["YOR", "Yoruba", "Languages"],
        ["PHY", "Physics", "Science"],
        ["CHM", "Chemistry", "Science"],
        ["ECO", "Economics", "Commercial"],
      ),
      houses: houses(["NIGER", "Niger House"], ["BENUE", "Benue House"]),
      classes: classes(
        Y,
        ["NUR2-G", "Nursery 2 Gold", "Nursery 2", "", "Lekki", 20, "L1"],
        ["P1-G", "Primary 1 Gold", "Primary 1", "", "Lekki", 30, "L4"],
        ["P6-B", "Primary 6 Blue", "Primary 6", "", "Lekki", 30, "L9"],
        ["JSS1-G", "JSS 1 Gold", "JSS 1", "", "Ikeja", 35, "K1"],
        ["SSS1-S", "SSS 1 Science", "SSS 1", "Science", "Ikeja", 35, "K7"],
        ["SSS3-C", "SSS 3 Commercial", "SSS 3", "Commercial", "Ikeja", 35, "K9"],
      ),
      staff: staff("eko-heights", "Folake Adebayo", "Chukwudi Obi", "Hauwa Suleiman", "Tope Alabi"),
    },
    learners: { "Nursery 2 Gold": 4, "Primary 1 Gold": 5, "Primary 6 Blue": 5, "JSS 1 Gold": 6, "SSS 1 Science": 6, "SSS 3 Commercial": 4 },
    ages: { "Nursery 2 Gold": 4, "Primary 1 Gold": 6, "Primary 6 Blue": 11, "JSS 1 Gold": 12, "SSS 1 Science": 15, "SSS 3 Commercial": 17 },
    names: "nigeria",
    boarders: 3,
    registerDay: "2026-12-07",
    marks: {
      className: "SSS 1 Science",
      course: "Physics",
      term: "First Term",
      preset: "ghana_wassce",
      components: [
        { name: "Continuous assessment", weight: 40, max: 40 },
        { name: "Exam", weight: 60, max: 60 },
      ],
      given: [[35, 48], [30, 38], [26, 30], [12, 15]],
    },
    fees: { tuition: 250000, boarding: 180000 },
  },
  {
    slug: "sankofa-tech",
    covers: [
      "Trades as programmes, with modules instead of subjects",
      "Practical work weighs more than the written exam",
      "Learners who board in halls",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Sankofa Technical Institute",
          code: "STI",
          type: "tvet",
          calendar_structure: "semesters",
          level_term: "year",
          group_term: "group",
          subject_term: "module",
          ownership: "public",
          gender_policy: "mixed",
          boarding: "day_and_boarding",
          email: "office@sankofa-tech.localhost",
          phone: "031 000 1006",
          address_line1: "Harbour Industrial Area",
          city: "Takoradi",
          region: "Western",
        },
      ],
      campuses: rows("code name is_main city", ["MAIN", "Harbour workshop", "yes", "Takoradi"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-09-14", "2027-06-25", "yes"]),
      terms: terms(
        [Y, "Semester 1", "semester", "2026-09-14", "2027-01-22"],
        [Y, "Semester 2", "semester", "2027-02-22", "2027-06-25"],
      ),
      levels: levels(
        ["VY1", "Year 1", "vocational", 15, 16],
        ["VY2", "Year 2", "vocational", 16, 17],
        ["VY3", "Year 3", "vocational", 17, 18, "Certificate II"],
      ),
      programmes: programmes(
        ["WELD", "Welding and Fabrication", "Certificate II", 6],
        ["ELEC", "Electrical Installation", "Certificate II", 6],
        ["FASH", "Fashion Design", "Certificate II", 6],
      ),
      subjects: subjects(
        ["WS101", "Workshop Safety", "Common modules", 2],
        ["TD101", "Technical Drawing", "Common modules", 3],
        ["WF101", "Arc Welding", "Welding", 6],
        ["EL101", "Domestic Wiring", "Electrical", 6],
        ["FD101", "Pattern Cutting", "Fashion", 6],
        ["ENT101", "Entrepreneurship", "Common modules", 2],
      ),
      houses: houses(["ANCHOR", "Anchor Hall"], ["ANVIL", "Anvil Hall"]),
      classes: classes(
        Y,
        ["WELD-1", "Welding 1", "Year 1", "Welding and Fabrication", "Harbour workshop", 20, "Workshop 1"],
        ["ELEC-1", "Electrical 1", "Year 1", "Electrical Installation", "Harbour workshop", 20, "Workshop 2"],
        ["FASH-2", "Fashion 2", "Year 2", "Fashion Design", "Harbour workshop", 20, "Studio"],
      ),
      staff: staff("sankofa-tech", "Joseph Arthur", "Beatrice Essien", "Grace Eshun", "Philip Aidoo"),
    },
    learners: { "Welding 1": 8, "Electrical 1": 7, "Fashion 2": 6 },
    ages: { "Welding 1": 16, "Electrical 1": 16, "Fashion 2": 17 },
    names: "ghana",
    boarders: 3,
    registerDay: "2026-12-07",
    marks: {
      className: "Welding 1",
      course: "Arc Welding",
      term: "Semester 1",
      preset: "letter",
      components: [
        { name: "Practical", weight: 70, max: 50 },
        { name: "Written exam", weight: 30, max: 100 },
      ],
      given: [[46, 74], [40, 60], [31, 55], [20, "incomplete"]],
    },
    fees: { tuition: 700, boarding: 650 },
  },
  {
    slug: "baobab",
    covers: [
      "French as the school's language, with accents in names",
      "CFA francs, which have no cents",
      "Ivorian phone numbers, which keep their first zero",
    ],
    sheets: {
      school: [
        {
          name: "Collège Supérieur Baobab",
          code: "CSB",
          type: "college",
          education_system: "francophone",
          calendar_structure: "semesters",
          currency: "XOF",
          timezone: "Africa/Abidjan",
          locale: "fr",
          level_term: "year",
          group_term: "group",
          subject_term: "course",
          ownership: "private",
          gender_policy: "mixed",
          boarding: "day",
          email: "bureau@baobab.localhost",
          phone: "27 00 00 10 07",
          address_line1: "15 rue des Jardins",
          city: "Abidjan",
          country_code: "CI",
        },
      ],
      campuses: rows("code name is_main city", ["COC", "Cocody", "yes", "Abidjan"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-10-05", "2027-07-02", "yes"]),
      terms: terms(
        [Y, "Semestre 1", "semester", "2026-10-05", "2027-02-12"],
        [Y, "Semestre 2", "semester", "2027-03-08", "2027-07-02"],
      ),
      levels: levels(["BTS1", "BTS 1", "tertiary", 18, 20], ["BTS2", "BTS 2", "tertiary", 19, 21, "BTS"]),
      programmes: programmes(
        ["CG", "Comptabilité et gestion", "BTS", 4, 120],
        ["INFO", "Développement informatique", "BTS", 4, 120],
      ),
      subjects: subjects(
        ["COMPTA1", "Comptabilité générale", "Gestion", 6],
        ["DROIT1", "Droit des affaires", "Gestion", 4],
        ["ALGO1", "Algorithmique", "Informatique", 6],
        ["WEB1", "Développement web", "Informatique", 5],
        ["ANG1", "Anglais", "Langues", 3],
      ),
      classes: classes(
        Y,
        ["CG1-A", "CG 1 A", "BTS 1", "Comptabilité et gestion", "Cocody", 40, "B12"],
        ["INFO1-A", "INFO 1 A", "BTS 1", "Développement informatique", "Cocody", 40, "Labo 1"],
        ["CG2-A", "CG 2 A", "BTS 2", "Comptabilité et gestion", "Cocody", 40, "B14"],
      ),
      staff: staff("baobab", "Hélène Assi", "Olivier Kacou", "Nadège Tano", "Rokia Sylla"),
    },
    learners: { "CG 1 A": 7, "INFO 1 A": 8, "CG 2 A": 5 },
    ages: { "CG 1 A": 19, "INFO 1 A": 19, "CG 2 A": 20 },
    names: "ivory_coast",
    boarders: 0,
    registerDay: "2026-12-07",
    marks: {
      className: "INFO 1 A",
      course: "Algorithmique",
      term: "Semestre 1",
      preset: "letter",
      components: [
        { name: "Contrôle continu", weight: 40, max: 20 },
        { name: "Examen", weight: 60, max: 20 },
      ],
      given: [[17, 16], [14, 15], [12, 9], [8, "absent"]],
    },
    fees: { tuition: 350000, boarding: 0 },
  },
  {
    slug: "adansi",
    covers: [
      "Level 100–400 and degree programmes with credits",
      "Course codes with a credit value, and a 4.0 grade-point scale",
      "Adult students, most without a guardian on record, some in halls",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Adansi University of Applied Sciences",
          code: "AUAS",
          type: "university",
          calendar_structure: "semesters",
          level_term: "level",
          group_term: "section",
          subject_term: "course",
          ownership: "private",
          gender_policy: "mixed",
          boarding: "day_and_boarding",
          email: "registry@adansi.localhost",
          phone: "032 000 1008",
          address_line1: "University Road",
          city: "Obuasi",
          region: "Ashanti",
        },
      ],
      campuses: rows("code name is_main city", ["MAIN", "Obuasi campus", "yes", "Obuasi"], ["CITY", "City campus", "no", "Kumasi"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-08-24", "2027-05-28", "yes"]),
      terms: terms(
        [Y, "Semester 1", "semester", "2026-08-24", "2026-12-18"],
        [Y, "Semester 2", "semester", "2027-01-18", "2027-05-28"],
      ),
      levels: levels(...[1, 2, 3, 4].map(n => [`L${n}00`, `Level ${n}00`, "tertiary", n + 17, n + 19])),
      programmes: programmes(
        ["BSC-CS", "Computer Science", "BSc", 8, 132],
        ["BSC-NUR", "Nursing", "BSc", 8, 140],
        ["BBA", "Business Administration", "BBA", 8, 124],
      ),
      subjects: subjects(
        ["CS101", "Introduction to Programming", "Computer Science", 3],
        ["CS201", "Data Structures", "Computer Science", 3],
        ["MATH101", "Calculus I", "Mathematics", 3],
        ["NUR101", "Foundations of Nursing", "Nursing", 4],
        ["BUS101", "Principles of Management", "Business", 3],
        ["COM101", "Communication Skills", "General studies", 2],
      ),
      houses: houses(["UNITY", "Unity Hall"], ["LEGACY", "Legacy Hall"]),
      classes: classes(
        Y,
        ["CS-100-A", "CS 100 A", "Level 100", "Computer Science", "Obuasi campus", 120, "LT 1"],
        ["CS-200-A", "CS 200 A", "Level 200", "Computer Science", "Obuasi campus", 100, "LT 2"],
        ["NUR-100-A", "Nursing 100 A", "Level 100", "Nursing", "Obuasi campus", 60, "LT 3"],
        ["BBA-100-A", "BBA 100 A", "Level 100", "Business Administration", "City campus", 80, "C1"],
      ),
      staff: staff("adansi", "Dr Kwadwo Frimpong", "Dr Linda Acheampong", "Felicia Badu", "Richard Gyasi"),
    },
    learners: { "CS 100 A": 10, "CS 200 A": 6, "Nursing 100 A": 8, "BBA 100 A": 6 },
    ages: { "CS 100 A": 18, "CS 200 A": 19, "Nursing 100 A": 18, "BBA 100 A": 22 },
    names: "ghana",
    boarders: 2,
    registerDay: "2026-12-07",
    marks: {
      className: "CS 100 A",
      course: "Introduction to Programming",
      term: "Semester 1",
      preset: "gpa_4",
      components: [
        { name: "Coursework", weight: 40, max: 40 },
        { name: "Final exam", weight: 60, max: 100 },
      ],
      given: [[36, 85], [30, 76], [27, 61], [20, 38]],
    },
    fees: { tuition: 4200, boarding: 1500 },
  },
  {
    slug: "kente-digital",
    covers: [
      "Rolling intakes instead of terms",
      "Cohorts on short courses, with no levels at all",
      "Working adults, who are their own contact",
    ],
    sheets: {
      school: [
        {
          ...ghana,
          name: "Kente Digital Academy",
          code: "KDA",
          type: "training",
          calendar_structure: "rolling",
          level_term: "stage",
          group_term: "cohort",
          subject_term: "unit",
          ownership: "private",
          gender_policy: "mixed",
          boarding: "day",
          email: "hello@kente-digital.localhost",
          phone: "030 000 1009",
          address_line1: "Innovation Hub, Ring Road",
          city: "Accra",
          region: "Greater Accra",
        },
      ],
      campuses: rows("code name is_main city", ["HUB", "Ring Road hub", "yes", "Accra"]),
      years: rows("name starts_on ends_on is_current", [Y, "2026-09-07", "2027-07-30", "yes"]),
      terms: terms(
        [Y, "September intake", "intake", "2026-09-07", "2026-11-27"],
        [Y, "January intake", "intake", "2027-01-11", "2027-04-02"],
        [Y, "May intake", "intake", "2027-05-10", "2027-07-30"],
      ),
      programmes: programmes(
        ["WEBDEV", "Web Development Bootcamp", "Certificate", 1],
        ["DATA", "Data Analysis", "Certificate", 1],
        ["DIGMKT", "Digital Marketing", "Certificate", 1],
      ),
      subjects: subjects(
        ["HTML", "HTML and CSS", "Web"],
        ["JS", "JavaScript", "Web"],
        ["SQL", "SQL Basics", "Data"],
        ["SEO", "Search and Social Media", "Marketing"],
        ["CAREER", "Career Skills", "General"],
      ),
      classes: classes(
        Y,
        ["WEB-SEP26", "Web Sept 2026", "", "Web Development Bootcamp", "Ring Road hub", 25, "Lab A"],
        ["DATA-SEP26", "Data Sept 2026", "", "Data Analysis", "Ring Road hub", 25, "Lab B"],
        ["MKT-JAN27", "Marketing Jan 2027", "", "Digital Marketing", "Ring Road hub", 25, "Lab A"],
      ),
      staff: staff("kente-digital", "Selasi Agbeko", "Dede Ayew", "Nana Yeboah", "Patience Kumi"),
    },
    learners: { "Web Sept 2026": 8, "Data Sept 2026": 7, "Marketing Jan 2027": 5 },
    ages: { "Web Sept 2026": 26, "Data Sept 2026": 31, "Marketing Jan 2027": 24 },
    names: "ghana",
    boarders: 0,
    registerDay: "2026-11-16",
    marks: {
      className: "Web Sept 2026",
      course: "JavaScript",
      term: "September intake",
      preset: "letter",
      components: [
        { name: "Project", weight: 80, max: 100 },
        { name: "Quiz", weight: 20, max: 10 },
      ],
      given: [[88, 9], [74, 7], [58, 6], ["incomplete", 5]],
    },
    fees: { tuition: 3500, boarding: 0 },
  },
];

/** Types where learners are adults: only every fourth has someone else on record. */
export const adults = new Set(["college", "university", "training"]);
