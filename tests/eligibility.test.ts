import { describe, expect, it } from "vitest";
import { assessReadiness, type RotationFacts } from "@/lib/eligibility";
import { nextLetterReference } from "@/lib/placement-letter";

const today = new Date(Date.UTC(2027, 5, 1));
const done = (over: Partial<RotationFacts> = {}): RotationFacts => ({
  endDate: new Date(Date.UTC(2027, 3, 25)),
  requiredHours: 160,
  requiredCases: 30,
  hours: 160,
  cases: 30,
  evaluated: true,
  ...over,
});

describe("assessReadiness", () => {
  it("is ready when every placement is finished, met and evaluated", () => {
    const r = assessReadiness([done(), done({ requiredHours: null, hours: 12 })], today);
    expect(r.issues).toEqual([]);
    expect(r).toMatchObject({ placements: 2, finished: 2, hours: 172, requiredHours: 160, cases: 60, requiredCases: 60 });
  });

  it("names each gap", () => {
    const r = assessReadiness(
      [done({ hours: 120.5, evaluated: false }), done({ endDate: new Date(Date.UTC(2027, 6, 1)), cases: 4, hours: 0 })],
      today
    );
    expect(r.issues).toEqual([
      "1 placement not finished",
      "120.5 of 320 hours approved",
      "34 of 60 cases approved",
      "1 supervisor evaluation missing",
    ]);
  });

  it("says when there is no clinical record at all", () => {
    expect(assessReadiness([], today).issues).toEqual(["No clinical placements recorded"]);
  });

  it("counts training from before Praxxt", () => {
    const prior = { placements: 3, hours: 480, cases: 90 };
    const onlyPrior = assessReadiness([], today, prior);
    expect(onlyPrior.issues).toEqual([]);
    expect(onlyPrior).toMatchObject({ placements: 3, finished: 3, hours: 480, cases: 90 });
    const mixed = assessReadiness([done()], today, prior, { minHours: 600, minCases: 100 });
    expect(mixed).toMatchObject({ placements: 4, finished: 4, hours: 640, requiredHours: 600, cases: 120, requiredCases: 100 });
    expect(mixed.issues).toEqual([]);
  });

  it("holds the student to the programme-wide totals", () => {
    const r = assessReadiness([done()], today, undefined, { minHours: 500, minCases: null });
    expect(r.requiredHours).toBe(500);
    expect(r.requiredCases).toBe(30);
    expect(r.issues).toEqual(["160 of 500 hours approved"]);
  });
});

describe("eligibility references", () => {
  it("count separately from placement letters", () => {
    expect(nextLetterReference("ACHS/NUR", 2027, ["ACHS/NUR/CP/2027/009"], "EL")).toBe("ACHS/NUR/EL/2027/001");
    expect(nextLetterReference("ACHS/NUR", 2027, ["ACHS/NUR/EL/2027/002"], "EL")).toBe("ACHS/NUR/EL/2027/003");
  });
});
