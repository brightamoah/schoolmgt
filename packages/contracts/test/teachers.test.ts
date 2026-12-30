import { describe, expect, it } from "vitest";
import { teachesCourse, usualTeacher, usualTeachingMode } from "../src";

const teachers = [
  { user_id: "class-teacher" },
];
const subject_teachers = [
  { user_id: "french", course_id: "FR" },
];

describe("who teaches a subject", () => {
  it("starts from how a stage is usually taught", () => {
    expect(usualTeachingMode("primary")).toBe("class_teacher");
    expect(usualTeachingMode("lower_secondary")).toBe("subject_teachers");
    expect(usualTeachingMode("tertiary")).toBe("subject_teachers");
    expect(usualTeachingMode(null)).toBe("class_teacher");
  });

  it("gives a class teacher every subject, also one somebody else takes", () => {
    const basic4 = { teaching_mode: "class_teacher" as const, teachers, subject_teachers };
    expect(teachesCourse(basic4, "class-teacher", "FR")).toBe(true);
    expect(teachesCourse(basic4, "french", "FR")).toBe(true);
    expect(teachesCourse(basic4, "french", "MATH")).toBe(false);
    expect(usualTeacher(basic4, "FR")).toBe("french");
    expect(usualTeacher(basic4, "MATH")).toBe("class-teacher");
  });

  it("keeps a class teacher out of subjects that have their own teacher", () => {
    const jhs1 = { teaching_mode: "subject_teachers" as const, teachers, subject_teachers };
    expect(teachesCourse(jhs1, "class-teacher", "FR")).toBe(false);
    expect(teachesCourse(jhs1, "french", "FR")).toBe(true);
    expect(usualTeacher(jhs1, "MATH")).toBeNull();
  });

  it("leaves a subject nobody was given with the class teacher", () => {
    expect(teachesCourse({ teaching_mode: "subject_teachers", teachers, subject_teachers }, "class-teacher", "MATH")).toBe(true);
  });
});
