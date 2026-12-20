import { beforeAll, describe, expect, it } from "vitest";
import { averageRating, effectiveStatus, formatPeriod, namesDiffer, normalizePin } from "@/lib/unit-evaluation";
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

describe("effectiveStatus", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("treats an unused link past its expiry as expired", () => {
    expect(effectiveStatus({ status: "PENDING", expiresAt: new Date("2026-12-19T00:00:00Z") }, now)).toBe("EXPIRED");
    expect(effectiveStatus({ status: "PENDING", expiresAt: new Date("2026-12-21T00:00:00Z") }, now)).toBe("PENDING");
  });
  it("never expires a completed evaluation", () => {
    expect(effectiveStatus({ status: "COMPLETED", expiresAt: new Date("2026-01-01T00:00:00Z") }, now)).toBe("COMPLETED");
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
