import { describe, expect, it } from "vitest";
import {
  allocatePlacements,
  matchSite,
  ordinal,
  parsePlacementSheet,
  seededRandom,
} from "@/lib/placement-allocation";

const sites = [
  { id: "kb", name: "Korle Bu Teaching Hospital" },
  { id: "ridge", name: "Ridge Regional Hospital" },
  { id: "37", name: "37 Military Hospital" },
  { id: "tema", name: "Tema General Hospital" },
  { id: "tema-pc", name: "Tema Polyclinic" },
];

describe("parsePlacementSheet", () => {
  it("reads email, student ID, name and ordered choices", () => {
    const { rows, error } = parsePlacementSheet([
      ["Student list 2027"],
      ["Name", "Email Address", "Index No.", "2nd Choice", "1st Choice"],
      ["Ama Serwaa", "AMA@x.edu ", 10234, "Ridge", "Korle Bu"],
      [null, null, null, null, null],
      ["Kofi", "", "S-2", "", "37 Military"],
    ]);
    expect(error).toBeUndefined();
    expect(rows).toEqual([
      { row: 3, email: "ama@x.edu", studentId: "10234", name: "Ama Serwaa", choices: ["Korle Bu", "Ridge"] },
      { row: 5, email: "", studentId: "S-2", name: "Kofi", choices: ["37 Military"] },
    ]);
  });

  it("says so when there is no email or student ID column", () => {
    expect(parsePlacementSheet([["Name", "Hospital"], ["Ama", "Ridge"]]).error).toMatch(/header row/);
  });

  it("joins first and last name columns", () => {
    const { rows } = parsePlacementSheet([
      ["First name", "Last name", "Email", "Preferred hospital"],
      ["Ama", "Serwaa", "a@x.edu", "Ridge"],
    ]);
    expect(rows[0].name).toBe("Ama Serwaa");
    expect(rows[0].choices).toEqual(["Ridge"]);
  });
});

describe("matchSite", () => {
  it("matches the full name, the name without generic words, and a unique start", () => {
    expect(matchSite("korle bu teaching hospital", sites)?.id).toBe("kb");
    expect(matchSite("Korle-Bu", sites)?.id).toBe("kb");
    expect(matchSite("Ridge Hospital", sites)?.id).toBe("ridge");
    expect(matchSite("37", sites)?.id).toBe("37"); // the start of only one name
    expect(matchSite("Ko", sites)).toBeNull(); // too short to guess from part of a name
    expect(matchSite("37 Military", sites)?.id).toBe("37");
  });

  it("refuses to guess between two sites", () => {
    expect(matchSite("Tema", sites)).toBeNull();
    expect(matchSite("Tema General", sites)?.id).toBe("tema");
  });

  it("returns null for unknown names", () => {
    expect(matchSite("Komfo Anokye", sites)).toBeNull();
    expect(matchSite("", sites)).toBeNull();
  });
});

describe("allocatePlacements", () => {
  const t = (minutes: number) => new Date(Date.UTC(2026, 11, 1, 0, minutes));

  it("gives earlier submitters their first choice when a hospital is full", () => {
    const result = allocatePlacements(
      [
        { studentId: "late", choices: ["kb", "ridge"], priorityAt: t(30) },
        { studentId: "early", choices: ["kb", "ridge"], priorityAt: t(10) },
      ],
      new Map([["kb", 1]]),
      seededRandom(1)
    );
    const byId = Object.fromEntries(result.map((r) => [r.studentId, r]));
    expect(byId.early).toMatchObject({ clinicalSiteId: "kb", choiceRank: 1, drawOrder: 1 });
    expect(byId.late).toMatchObject({ clinicalSiteId: "ridge", choiceRank: 2, drawOrder: 2 });
  });

  it("settles ties with the seeded draw, the same way every time", () => {
    const students = ["a", "b", "c", "d"].map((id) => ({ studentId: id, choices: ["kb"], priorityAt: t(0) }));
    const run = () => allocatePlacements(students, new Map([["kb", 2]]), seededRandom(42));
    const first = run();
    expect(first.filter((r) => r.clinicalSiteId === "kb")).toHaveLength(2);
    expect(first.filter((r) => r.clinicalSiteId === null)).toHaveLength(2);
    expect(run()).toEqual(first);
  });

  it("leaves a student unplaced when every choice is full or they have none", () => {
    const result = allocatePlacements(
      [
        { studentId: "x", choices: ["kb"], priorityAt: t(0) },
        { studentId: "y", choices: [], priorityAt: t(0) },
      ],
      new Map([["kb", 0]]),
      seededRandom(3)
    );
    expect(result.every((r) => r.clinicalSiteId === null && r.choiceRank === null)).toBe(true);
  });

  it("treats a site without a capacity entry as unlimited", () => {
    const students = Array.from({ length: 5 }, (_, i) => ({ studentId: `s${i}`, choices: ["ridge"], priorityAt: t(0) }));
    expect(allocatePlacements(students, new Map(), seededRandom(9)).every((r) => r.clinicalSiteId === "ridge")).toBe(true);
  });
});

describe("ordinal", () => {
  it("formats ranks", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd",
    ]);
  });
});
