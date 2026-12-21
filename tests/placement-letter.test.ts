import { describe, expect, it } from "vitest";
import {
  cleanReferencePrefix,
  defaultReferencePrefix,
  durationLabel,
  generateVerifyCode,
  longDate,
  nextLetterReference,
  normalizeVerifyCode,
} from "@/lib/placement-letter";

describe("defaultReferencePrefix", () => {
  it("uses the school's initials and the programme's name", () => {
    expect(defaultReferencePrefix("Accra College of Health Sciences", "BSc Nursing")).toBe("ACHS/NUR");
    expect(defaultReferencePrefix("Accra College of Health Sciences", "Diploma in Midwifery")).toBe("ACHS/MID");
    expect(defaultReferencePrefix("Accra College of Health Sciences", "BSc Physician Assistant Studies")).toBe("ACHS/PAS");
    expect(defaultReferencePrefix("Accra College of Health Sciences", "MBChB")).toBe("ACHS/PRG");
  });
  it("accepts only a clean prefix", () => {
    expect(cleanReferencePrefix(" achs/nur ")).toBe("ACHS/NUR");
    expect(cleanReferencePrefix("ACHS NUR")).toBe("ACHSNUR");
    expect(cleanReferencePrefix("ACHS//NUR")).toBeNull();
    expect(cleanReferencePrefix("ACHS-NUR")).toBeNull();
  });
});

describe("nextLetterReference", () => {
  it("counts up within the prefix and year", () => {
    expect(nextLetterReference("ACHS/NUR", 2027, [])).toBe("ACHS/NUR/CP/2027/001");
    expect(
      nextLetterReference("ACHS/NUR", 2027, ["ACHS/NUR/CP/2027/013", "ACHS/NUR/CP/2026/090", "ACHS/MID/CP/2027/050"])
    ).toBe("ACHS/NUR/CP/2027/014");
  });
});

describe("verification codes", () => {
  it("are made from the unambiguous alphabet", () => {
    let i = 0;
    const code = generateVerifyCode((n) => i++ % n);
    expect(code).toMatch(/^PX-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  });
  it("are read back however they're typed", () => {
    expect(normalizeVerifyCode("px7k3mq9dz")).toBe("PX-7K3M-Q9DZ");
    expect(normalizeVerifyCode(" PX 7K3M Q9DZ ")).toBe("PX-7K3M-Q9DZ");
    expect(normalizeVerifyCode("7K3M-Q9DZ")).toBe("PX-7K3M-Q9DZ");
  });
  it("reject what can't be a code", () => {
    expect(normalizeVerifyCode("PX-7K3M-Q9D")).toBeNull();
    expect(normalizeVerifyCode("PX-7K3M-Q9D0")).toBeNull();
  });
});

describe("letter wording", () => {
  it("writes dates in full", () => {
    expect(longDate(new Date(Date.UTC(2027, 2, 1)), true)).toBe("Monday, 1 March 2027");
  });
  it("gives the length in weeks", () => {
    expect(durationLabel(new Date(Date.UTC(2027, 2, 1)), new Date(Date.UTC(2027, 3, 25)))).toBe("8 weeks");
    expect(durationLabel(new Date(Date.UTC(2027, 2, 1)), new Date(Date.UTC(2027, 3, 30)))).toBe("9 weeks");
    expect(durationLabel(new Date(Date.UTC(2027, 2, 1)), new Date(Date.UTC(2027, 2, 5)))).toBe("5 days");
  });
});
