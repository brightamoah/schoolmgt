import { describe, expect, it } from "vitest";
import {
  addLearnerGuardianRequestSchema,
  createLearnerRequestSchema,
  defaultPermissionsForRole,
  enrolmentStatusForLeaving,
  guardianInputSchema,
  guardianLookupRequestQuerySchema,
  hasPermission,
  learnerDetailQuerySchema,
} from "../src/index";

const UUID_V7 = "0192f4c1-7a2e-7c3b-9f10-2d6a8e4b1c55";
const OTHER_UUID_V7 = "0192f4c1-7a2e-7c3b-9f10-2d6a8e4b1c56";

describe("guardian input", () => {
  it("normalises phones against the school's country", () => {
    const parsed = guardianInputSchema.parse({
      first_name: " Akosua ",
      last_name: "Mensah",
      phone: "024 123 4567",
      alt_phone: "",
      email: "",
    });
    expect(parsed).toMatchObject({
      first_name: "Akosua",
      phone: "+233241234567",
      alt_phone: null,
      email: null,
    });
    expect(parsed).not.toHaveProperty("phone_country");

    const nigerian = guardianInputSchema.parse({
      first_name: "Ada",
      last_name: "Obi",
      phone: "0803 123 4567",
      phone_country: "ng",
    });
    expect(nigerian.phone).toBe("+2348031234567");
  });

  it("keeps the first zero where it belongs to the number", () => {
    const ivorian = { first_name: "Aya", last_name: "Koné", phone_country: "CI" };
    for (const phone of ["07 00 00 10 01", "+225 07 00 00 10 01", "00225 0700001001"]) {
      expect(guardianInputSchema.parse({ ...ivorian, phone }).phone).toBe("+2250700001001");
    }
    expect(guardianInputSchema.parse({ ...ivorian, phone_country: "BJ", phone: "01 90 00 10 01" }).phone).toBe("+2290190001001");
  });

  it("reports a bad phone on the phone field", () => {
    const result = guardianInputSchema.safeParse({ first_name: "Kofi", last_name: "Boateng", phone: "12" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["phone"]);
  });

  it("needs exactly one of an existing or a new guardian", () => {
    const flags = { relationship: "father" };
    expect(addLearnerGuardianRequestSchema.safeParse({ ...flags }).success).toBe(false);
    expect(addLearnerGuardianRequestSchema.safeParse({ ...flags, guardian_id: UUID_V7 }).success).toBe(true);
    expect(
      addLearnerGuardianRequestSchema.safeParse({
        ...flags,
        guardian_id: UUID_V7,
        guardian: { first_name: "Kofi", last_name: "Boateng", phone: "0201234567" },
      }).success,
    ).toBe(false);
  });

  it("normalises the lookup phone", () => {
    expect(guardianLookupRequestQuerySchema.parse({ phone: "0241234567" })).toEqual({ phone: "+233241234567" });
  });
});

describe("learner input", () => {
  const base = {
    institution_id: UUID_V7,
    first_name: "Ama",
    last_name: "Mensah",
    admission_date: "2026-09-01",
  };

  it("generates the admission number when it is blank", () => {
    const parsed = createLearnerRequestSchema.parse({ ...base, admission_number: "" });
    expect(parsed.admission_number).toBeNull();
    expect(parsed.residency).toBe("day");
    expect(parsed.guardians).toEqual([]);
    expect(parsed.enrolment).toBeNull();
    expect(createLearnerRequestSchema.parse({ ...base, admission_number: " akm/2026/0007 " }).admission_number).toBe(
      "AKM/2026/0007",
    );
  });

  it("rejects a birth date after admission and two primary contacts", () => {
    expect(createLearnerRequestSchema.safeParse({ ...base, date_of_birth: "2026-09-02" }).success).toBe(false);
    const primary = { guardian_id: UUID_V7, relationship: "mother", is_primary: true };
    expect(
      createLearnerRequestSchema.safeParse({
        ...base,
        guardians: [
          primary,
          { ...primary, guardian_id: OTHER_UUID_V7 },
        ],
      }).success,
    ).toBe(false);
  });

  it("only shows health notes when the portal asks", () => {
    expect(learnerDetailQuerySchema.parse({ tenant_id: UUID_V7 }).include_health).toBe(false);
    expect(learnerDetailQuerySchema.parse({ tenant_id: UUID_V7, include_health: "true" }).include_health).toBe(true);
  });

  it("closes enrolments to match the leaving reason", () => {
    expect(enrolmentStatusForLeaving("graduated")).toBe("completed");
    expect(enrolmentStatusForLeaving("suspended")).toBeNull();
  });
});

describe("learner permissions", () => {
  it("lets registrars manage and teachers only view", () => {
    expect(hasPermission(defaultPermissionsForRole("registrar"), "learners.manage")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("teacher"), "learners.view")).toBe(true);
    expect(hasPermission(defaultPermissionsForRole("teacher"), "learners.manage")).toBe(false);
    expect(hasPermission(defaultPermissionsForRole("guardian"), "learners.view")).toBe(false);
  });
});
