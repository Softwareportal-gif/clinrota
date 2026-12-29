// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  rotation: { findUnique: vi.fn() },
  competencyEvaluation: { findFirst: vi.fn() },
  logEntry: { count: vi.fn(), findMany: vi.fn() },
  logEntryCompetency: { findMany: vi.fn() },
  unitEvaluationRequest: { findMany: vi.fn() },
  timesheetEntry: { aggregate: vi.fn() },
}));
const rubric = vi.hoisted(() => ({ percent: 80 as number | null }));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/evaluation-criteria", () => ({ evaluationTemplate: () => ({ rubric: {} }) }));
vi.mock("@/lib/discipline-template", () => ({ parseRubric: () => ({}), rubricPercent: () => rubric.percent }));

import { computeRotationScore, resolveWeights, unitEvaluationPercent } from "@/lib/scoring";
import { displayParts, scoreSummary } from "@/lib/score-display";

const NOW = new Date(Date.UTC(2027, 0, 10));

type Setup = {
  weights?: { supervisorWeight: number; logbookWeight: number; unitEvaluationWeight: number; hoursWeight: number };
  finalEvaluation?: boolean;
  approved?: number;
  rejected?: number;
  unitRatings?: Record<string, number>[];
  hours?: number;
  requiredHours?: number | null;
  requiredCases?: number | null;
  endDate?: Date;
};

function setup(s: Setup = {}) {
  db.rotation.findUnique.mockResolvedValue({
    id: "r1",
    studentId: "s1",
    endDate: s.endDate ?? new Date(Date.UTC(2027, 0, 27)),
    minHoursOverride: null,
    minCasesOverride: null,
    program: {
      scoringConfig: s.weights ? { ...s.weights, passThreshold: 60 } : null,
      requiredCompetencies: [],
      disciplineTemplate: null,
      defaultMinHours: s.requiredHours === undefined ? 100 : s.requiredHours,
      defaultMinCases: s.requiredCases === undefined ? null : s.requiredCases,
    },
  });
  db.competencyEvaluation.findFirst.mockResolvedValue(
    s.finalEvaluation ? { ratings: [{ dimension: "a", level: 3 }], disciplineTemplate: null } : null
  );
  const approved = s.approved ?? 0;
  const rejected = s.rejected ?? 0;
  db.logEntry.count.mockImplementation(({ where }: { where: { status: string } }) =>
    Promise.resolve(where.status === "APPROVED" ? approved : rejected)
  );
  const full = { subjective: "one two three", objectiveFindings: "one two three", assessment: "one two three", plan: "one two three" };
  db.logEntry.findMany.mockImplementation(({ where }: { where: { status?: string } }) =>
    Promise.resolve(
      where.status === "APPROVED"
        ? Array.from({ length: approved }, () => full)
        : Array.from({ length: approved + rejected }, () => ({ occurredAt: NOW, submittedAt: NOW }))
    )
  );
  db.logEntryCompetency.findMany.mockResolvedValue([]);
  db.unitEvaluationRequest.findMany.mockResolvedValue((s.unitRatings ?? []).map((ratings) => ({ ratings })));
  db.timesheetEntry.aggregate.mockResolvedValue({ _sum: { hours: s.hours ?? null } });
}

const QUARTERS = { supervisorWeight: 0.4, logbookWeight: 0.2, unitEvaluationWeight: 0.3, hoursWeight: 0.1 };

beforeEach(() => {
  vi.clearAllMocks();
  rubric.percent = 80;
});

describe("score parts", () => {
  it("keeps the original 70/30 split for a programme that never saved settings", () => {
    expect(resolveWeights(null)).toEqual({ supervisor: 0.7, logbook: 0.3, unitEvaluation: 0, hours: 0 });
  });

  it("turns weekly ratings of 1-5 into a percentage, 5 of 5 being 100%", () => {
    expect(unitEvaluationPercent([{ a: 5, b: 5 }])).toBe(100);
    expect(unitEvaluationPercent([{ a: 4 }, { a: 3, b: 5 }])).toBeCloseTo(80);
    expect(unitEvaluationPercent([])).toBeNull();
    expect(unitEvaluationPercent([null, { x: "bad" }])).toBeNull();
  });
});

describe("computeRotationScore", () => {
  it("starts at 0 of 100 and in progress when nothing is in yet", async () => {
    setup({ weights: QUARTERS });
    const r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.computedFinalScore).toBe(0);
    expect(r.complete).toBe(false);
    expect(r.passed).toBe(false);
    expect(r.parts.every((p) => p.percent === null)).toBe(true);
  });

  it("builds up as weekly evaluations, cases and hours come in, before the final evaluation", async () => {
    setup({ weights: QUARTERS, unitRatings: [{ a: 4, b: 4 }], approved: 2, hours: 50 });
    const r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    const by = Object.fromEntries(r.parts.map((p) => [p.key, p]));
    expect(by.unitEvaluation.earned).toBeCloseTo(24); // 80% of 30
    expect(by.logbook.percent).toBeCloseTo(100); // all approved, on time, complete
    expect(by.logbook.earned).toBeCloseTo(20);
    expect(by.hours.earned).toBeCloseTo(5); // 50 of 100 hours, of 10
    expect(by.supervisor.earned).toBe(0);
    expect(r.computedFinalScore).toBeCloseTo(49);
    expect(r.complete).toBe(false);
    expect(r.passed).toBe(false);
  });

  it("is final and can pass once the final evaluation is in", async () => {
    setup({ weights: QUARTERS, unitRatings: [{ a: 4 }], approved: 2, hours: 100, finalEvaluation: true });
    const r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.computedFinalScore).toBeCloseTo(24 + 20 + 10 + 32);
    expect(r.complete).toBe(true);
    expect(r.passed).toBe(true);
  });

  it("does not pass while hours or cases are still short, whatever the score", async () => {
    setup({ weights: QUARTERS, unitRatings: [{ a: 5 }], approved: 2, hours: 100, finalEvaluation: true, requiredCases: 5 });
    const r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.complete).toBe(true);
    expect(r.passed).toBe(false);
    expect(r.requirementsMissing).toEqual(["3 more approved cases"]);
  });

  it("caps hours at 100% and counts any approved hours fully when none are required", async () => {
    setup({ weights: QUARTERS, hours: 150 });
    let r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.hoursScore).toBe(100);
    setup({ weights: QUARTERS, hours: 3, requiredHours: null });
    r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.hoursScore).toBe(100);
  });

  it("without a final evaluation part, becomes final when the placement ends", async () => {
    const noFinal = { supervisorWeight: 0, logbookWeight: 0.5, unitEvaluationWeight: 0.5, hoursWeight: 0 };
    setup({ weights: noFinal, approved: 1, unitRatings: [{ a: 5 }] });
    let r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.complete).toBe(false);
    setup({ weights: noFinal, approved: 1, unitRatings: [{ a: 5 }], endDate: new Date(Date.UTC(2027, 0, 5)) });
    r = await computeRotationScore("r1", NOW);
    if (!r.scoreable) throw new Error("not scoreable");
    expect(r.complete).toBe(true);
    expect(r.computedFinalScore).toBeCloseTo(100);
  });
});

describe("score display", () => {
  const stored = {
    supervisorScore: null,
    logbookScore: 90,
    unitEvaluationScore: 80,
    hoursScore: null,
    finalScore: 42,
    complete: false,
    passed: false,
    isOverridden: false,
  };

  it("lists only the parts a programme counts, with their points", () => {
    const parts = displayParts(stored, { supervisor: 0.5, logbook: 0.2, unitEvaluation: 0.3, hours: 0 });
    expect(parts.map((p) => p.key)).toEqual(["logbook", "unitEvaluation", "supervisor"]);
    expect(parts[0]).toMatchObject({ earned: 18, max: 20 });
    expect(parts[2]).toMatchObject({ percent: null, earned: 0, max: 50 });
  });

  it("says 'so far' while in progress and Pass/Fail once final", () => {
    expect(scoreSummary(stored)).toBe("Score so far 42 of 100");
    expect(scoreSummary({ ...stored, complete: true, finalScore: 87.34, passed: true })).toBe("87.3% · Pass");
    expect(scoreSummary({ ...stored, complete: true, finalScore: 50, isOverridden: true })).toBe("50.0% · Fail (overridden)");
  });
});
