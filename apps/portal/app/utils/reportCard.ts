import type { Institution, ReportCard, ReportCardDesign } from "@athena/contracts";
import { GRADING_PRESETS } from "@athena/contracts";

/** Formats a numeric rank as an ordinal ("1st", "2nd", "3rd", "5th" in English). */
export function formatOrdinal(position: number, locale: string): string {
  if (locale.startsWith("fr")) {
    return position === 1
      ? "1er"
      : `${position}e`;
  }
  if (locale.startsWith("es")) return `${position}.º`;
  const mod100 = position % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${position}th`;
  switch (position % 10) {
    case 1:
      return `${position}st`;
    case 2:
      return `${position}nd`;
    case 3:
      return `${position}rd`;
    default:
      return `${position}th`;
  }
}

/** Realistic Ghanaian terminal report sample for the live designer preview. */
export function buildSampleReportCard(institution: Institution, design: ReportCardDesign): ReportCard {
  const bands = GRADING_PRESETS.letter.bands;
  const classCompId = "00000000-0000-7000-8000-000000000001";
  const examCompId = "00000000-0000-7000-8000-000000000002";

  const rawSubjects = [
    {
      name: "English Language",
      code: "ENG",
      cls: 26,
      exam: 58,
      avg: 71,
      high: 96,
      pos: 4,
    },
    {
      name: "Integrated Science",
      code: "SCI",
      cls: 23,
      exam: 52,
      avg: 75,
      high: 92,
      pos: 9,
    },
    {
      name: "Mathematics",
      code: "MTH",
      cls: 28,
      exam: 63,
      avg: 73,
      high: 91,
      pos: 1,
    },
    {
      name: "Social Studies",
      code: "SOC",
      cls: 22,
      exam: 49,
      avg: 71,
      high: 93,
      pos: 11,
    },
    {
      name: "Computing",
      code: "ICT",
      cls: 27,
      exam: 64,
      avg: 74,
      high: 94,
      pos: 2,
    },
    {
      name: "Creative Arts",
      code: "ART",
      cls: 25,
      exam: 55,
      avg: 77,
      high: 96,
      pos: 6,
    },
    {
      name: "French",
      code: "FRE",
      cls: 18,
      exam: 41,
      avg: 72,
      high: 94,
      pos: 18,
    },
    {
      name: "Ghanaian Language",
      code: "GHL",
      cls: 20,
      exam: 45,
      avg: 76,
      high: 93,
      pos: 15,
    },
    {
      name: "Religious & Moral Education",
      code: "RME",
      cls: 26,
      exam: 61,
      avg: 76,
      high: 95,
      pos: 3,
    },
  ];

  const subjects = rawSubjects.map((item, idx) => {
    const total = item.cls + item.exam;
    const band = bands.find(b => total >= b.min_score) ?? bands.at(-1)!;
    return {
      course_id: `00000000-0000-7000-8000-00000000010${idx}`,
      name: item.name,
      code: item.code,
      components: [
        {
          component_id: classCompId,
          name: "Class Score",
          kind: "class_work" as const,
          weight: 30,
          percent: Math.round((item.cls / 30) * 100),
          score: item.cls,
        },
        {
          component_id: examCompId,
          name: "Exam Score",
          kind: "exam" as const,
          weight: 70,
          percent: Math.round((item.exam / 70) * 100),
          score: item.exam,
        },
      ],
      total,
      complete: true,
      grade: band.grade,
      grade_point: band.grade_point,
      remark: band.remark,
      is_pass: band.is_pass,
      position: item.pos,
      class_average: item.avg,
      highest: item.high,
      lowest: Math.max(32, item.avg - 24),
    };
  });

  const totalScore = subjects.reduce((sum, item) => sum + (item.total ?? 0), 0);

  return {
    learner: {
      id: "00000000-0000-7000-8000-000000000999",
      admission_number: `${institution.code || "SCH"}/2026/0897`,
      first_name: "Kwame",
      middle_name: "Asante",
      last_name: "Mensah",
      preferred_name: null,
      sex: "male",
      photo_version: null,
    },
    class: {
      id: "00000000-0000-7000-8000-000000000010",
      name: "Basic 6A",
      level_name: "Basic 6",
    },
    year: { id: "00000000-0000-7000-8000-000000000020", name: "2026/2027" },
    period: { id: "00000000-0000-7000-8000-000000000030", name: "Term 1" },
    period_ends_on: "2026-12-18",
    periods: [
      { id: "00000000-0000-7000-8000-000000000030", name: "Term 1", published: true },
    ],
    status: "published",
    published_at: "2026-12-18T12:00:00.000Z",
    show_positions: true,
    design,
    scheme: {
      id: "00000000-0000-7000-8000-000000000040",
      name: "Letter Grades (A–F)",
      version: 1,
      bands,
    },
    components: [
      {
        id: classCompId,
        name: "Class Score",
        kind: "class_work",
        weight: 30,
      },
      {
        id: examCompId,
        name: "Exam Score",
        kind: "exam",
        weight: 70,
      },
    ],
    subjects,
    total: totalScore,
    average: Number((totalScore / subjects.length).toFixed(1)),
    position: 5,
    class_size: 31,
    passed: subjects.filter(item => item.is_pass).length,
    attendance: {
      attended: 77,
      counted: 90,
      rate: 85.6,
    },
    remarks: {
      conduct: "Respectful, punctual and works well with classmates.",
      interest: "Mathematics club, coding and school choir.",
      class_teacher_remark: "Excellent analytical work this term. Focus a little more on French vocabulary next term.",
      head_teacher_remark: "Commendable performance. Keep up the steady effort.",
      updated_at: "2026-12-18T12:00:00.000Z",
    },
    next_term_begins: "2027-01-12",
    can_edit_remarks: false,
    can_edit_head_remark: false,
  };
}
