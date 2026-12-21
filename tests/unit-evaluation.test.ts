import { beforeAll, describe, expect, it } from "vitest";
import { averageRating, formatPeriod, namesDiffer, normalizePin, parseDraft } from "@/lib/unit-evaluation";
import { isValidToken, tokenRequestId, unitEvaluationToken } from "@/lib/unit-evaluation-token";

beforeAll(() => {
  process.env.AUTH_SECRET = "test-secret";
});

const request = { id: "6f1c2a3b-0000-4000-8000-000000000001", linkVersion: 1 };

describe("unit evaluation links", () => {
  it("accepts the link it signed", () => {
    const token = unitEvaluationToken(request);
    expect(tokenRequestId(token)).toBe(request.id);
    expect(isValidToken(token, request)).toBe(true);
  });

  it("rejects a tampered signature", () => {
    const token = unitEvaluationToken(request);
    const tampered = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
    expect(isValidToken(tampered, request)).toBe(false);
  });

  it("retires old links when the version is bumped", () => {
    const old = unitEvaluationToken(request);
    expect(isValidToken(old, { ...request, linkVersion: 2 })).toBe(false);
  });

  it("doesn't let one request's signature open another", () => {
    const token = unitEvaluationToken(request);
    expect(isValidToken(token, { id: "another-id", linkVersion: 1 })).toBe(false);
  });

  it("refuses malformed tokens", () => {
    expect(tokenRequestId("no-dot")).toBeNull();
    expect(tokenRequestId("a.b.c")).toBeNull();
    expect(tokenRequestId(".sig")).toBeNull();
  });
});

describe("parseDraft", () => {
  it("keeps the answers the form can produce", () => {
    const draft = parseDraft({
      decisions: { e1: "approve", e2: "revise" },
      entryComments: { e2: "Add vitals" },
      ratings: { conduct: 4, skills: 5 },
      fullName: "Abena Mensah",
      rank: "Ward In-charge",
      pin: "RGN 12345",
      comments: "Good week",
      lastField: "rating_skills",
    });
    expect(draft).toEqual({
      decisions: { e1: "approve", e2: "revise" },
      entryComments: { e2: "Add vitals" },
      ratings: { conduct: 4, skills: 5 },
      fullName: "Abena Mensah",
      rank: "Ward In-charge",
      pin: "RGN 12345",
      comments: "Good week",
      lastField: "rating_skills",
    });
  });
  it("drops anything else", () => {
    const draft = parseDraft({
      decisions: { e1: "delete" },
      ratings: { conduct: 9, skills: 2.5, unknown: 3 },
      fullName: 42,
      comments: "x".repeat(5000),
      lastField: "a\"]; alert(1)",
      extra: "ignored",
    });
    expect(draft?.decisions).toEqual({});
    expect(draft?.ratings).toEqual({});
    expect(draft?.fullName).toBe("");
    expect(draft?.comments).toHaveLength(4000);
    expect(draft?.lastField).toBe("");
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft([1, 2])).toBeNull();
  });
});

describe("namesDiffer", () => {
  it("matches names that share a word, ignoring titles and case", () => {
    expect(namesDiffer("Sister Akosua Mensah", "akosua mensah")).toBe(false);
    expect(namesDiffer("Mrs. Mensah", "Ama Mensah")).toBe(false);
  });
  it("flags names with nothing in common", () => {
    expect(namesDiffer("Kofi Boateng", "Akosua Mensah")).toBe(true);
  });
  it("doesn't flag when a name is only a title", () => {
    expect(namesDiffer("Sister", "Akosua Mensah")).toBe(false);
  });
});

describe("helpers", () => {
  it("normalizes PINs for comparison", () => {
    expect(normalizePin(" rgn 123-456 ")).toBe("RGN123456");
  });
  it("averages the ratings it knows", () => {
    expect(averageRating({ conduct: 4, knowledge: 3, skills: 5, communication: 4, safety: 4, initiative: 4 })).toBe(4);
    expect(averageRating({})).toBeNull();
  });
  it("writes a compact period", () => {
    expect(formatPeriod(new Date("2026-12-07T00:00:00Z"), new Date("2026-12-13T00:00:00Z"))).toBe("7 Dec – 13 Dec 2026");
  });
});
