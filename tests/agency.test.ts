import { describe, expect, it } from "vitest";
import { councilCsv, councilLetterWhere, readCouncilFilters, type CouncilLetter } from "@/lib/agency";

describe("readCouncilFilters", () => {
  it("defaults to issued letters, page 1", () => {
    expect(readCouncilFilters({})).toEqual({ status: "ISSUED", schoolId: null, examination: null, decision: null, q: null, page: 1 });
  });
  it("reads and trims the filters, ignoring a bad page", () => {
    expect(readCouncilFilters({ status: "REVOKED", school: "s1", exam: " May 2027 ", decision: "QUERIED", q: "  efua ", page: "-3" })).toEqual({
      status: "REVOKED",
      schoolId: "s1",
      examination: "May 2027",
      decision: "QUERIED",
      q: "efua",
      page: 1,
    });
    expect(readCouncilFilters({ status: "anything", page: "4", decision: "BOGUS" })).toMatchObject({ status: "ISSUED", page: 4, decision: null });
  });
});

describe("councilLetterWhere", () => {
  it("never leaves the council's own letters, and keeps suspended schools' letters", () => {
    const where = councilLetterWhere("NMC", { status: "ISSUED", schoolId: null, examination: null, decision: null, q: "x" });
    expect(where.regulatoryBody).toBe("NMC");
    expect(where.program).toBeUndefined();
    expect(where.OR).toHaveLength(4);
  });
  it("filters by school and decision", () => {
    const where = councilLetterWhere("NMC", { status: "ISSUED", schoolId: "s1", examination: null, decision: "REGISTERED", q: null });
    expect(where.program).toEqual({ institutionId: "s1" });
    expect(where.councilDecision).toBe("REGISTERED");
  });
});

describe("councilCsv", () => {
  it("quotes values and neutralises spreadsheet formulas", () => {
    const letter = {
      reference: "ACHS/NUR/EL/2027/001",
      verifyCode: "PX-AAAA-BBBB",
      status: "ISSUED",
      student: { studentIdNumber: "S-1", user: { name: '=HYPERLINK("x") "Ama"' } },
      program: { name: "BSc Nursing", institution: { id: "i", name: "Accra College" } },
      examination: "Licensure Examination, May 2027",
      completedOn: new Date("2027-04-30T00:00:00Z"),
      createdAt: new Date("2027-05-02T00:00:00Z"),
      placements: 4,
      clinicalHours: 640.5,
      approvedCases: 120,
      priorPlacements: 0,
      priorHours: 0,
      priorCases: 0,
      councilDecision: "QUERIED",
      councilNote: "Missing transcript",
    } as unknown as CouncilLetter;
    const [head, row] = councilCsv([letter]).trim().split("\r\n");
    expect(head.startsWith('"Reference","Verification code"')).toBe(true);
    expect(row).toContain(`"'=HYPERLINK(""x"") ""Ama"""`);
    expect(row).toContain('"Licensure Examination, May 2027"');
    expect(row).toContain('"2027-04-30"');
    expect(row).toContain('"640.5"');
    expect(row).toContain('"Queried by the council","Missing transcript"');
  });
});
