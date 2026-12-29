import { prisma } from "@/lib/prisma";
import { parseRubric, rubricPercent } from "@/lib/discipline-template";
import { evaluationTemplate } from "@/lib/evaluation-criteria";
import { checkRequirements, isSoapComplete } from "@/lib/rotation-requirements";
import { parseRatings } from "@/lib/unit-evaluation";
import { SCORE_PARTS, type ScorePartKey } from "@/lib/score-parts";

export { SCORE_PARTS, type ScorePartKey } from "@/lib/score-parts";

// ── Tunable constants ───────────────────────────────────────────────────
// Logbook sub-component weights (must sum to 1.0). Only the top-level parts
// are coordinator-configurable via ScoringConfig for now — these
// sub-weights are a fixed formula until real usage data suggests better
// ones. Change them here if that happens.
export const LOGBOOK_SUBWEIGHTS = {
  competencyCoverage: 0.4,
  approvalRate: 0.3,
  timeliness: 0.15,
  soapCompleteness: 0.15,
} as const;

export const DEFAULT_SUPERVISOR_WEIGHT = 0.7;
export const DEFAULT_LOGBOOK_WEIGHT = 0.3;
export const DEFAULT_UNIT_EVALUATION_WEIGHT = 0;
export const DEFAULT_HOURS_WEIGHT = 0;
export const DEFAULT_PASS_THRESHOLD = 60;

// An entry is "on time" if submitted within this many hours of the case date.
const TIMELINESS_WINDOW_MS = 48 * 60 * 60 * 1000;

// Weekly ward evaluations are rated 1–5; 5 of 5 is 100%.
const UNIT_EVALUATION_TOP = 5;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type ScoreWeights = Record<ScorePartKey, number>;

// A programme's weights, each 0–1 and together 1. A programme that never
// saved its settings keeps the original supervisor 70 / logbook 30 split.
export function resolveWeights(
  config: { supervisorWeight: number; logbookWeight: number; unitEvaluationWeight: number; hoursWeight: number } | null | undefined
): ScoreWeights {
  return {
    supervisor: config?.supervisorWeight ?? DEFAULT_SUPERVISOR_WEIGHT,
    logbook: config?.logbookWeight ?? DEFAULT_LOGBOOK_WEIGHT,
    unitEvaluation: config?.unitEvaluationWeight ?? DEFAULT_UNIT_EVALUATION_WEIGHT,
    hours: config?.hoursWeight ?? DEFAULT_HOURS_WEIGHT,
  };
}

// Average of a set of completed weekly ward evaluations, as a percentage.
export function unitEvaluationPercent(ratingSets: unknown[]): number | null {
  const values = ratingSets.flatMap((r) => Object.values(parseRatings(r)));
  if (values.length === 0) return null;
  const average = values.reduce((sum, v) => sum + v, 0) / values.length;
  return clamp((average / UNIT_EVALUATION_TOP) * 100, 0, 100);
}

export type ScoreBreakdown = {
  competencyCoverageScore: number;
  approvalRateScore: number;
  timelinessScore: number;
  completenessScore: number;
};

export type ScorePart = {
  key: ScorePartKey;
  label: string;
  weight: number; // 0–1
  percent: number | null; // 0–100, null until it has results
  earned: number; // points of 100 this part has earned so far
  max: number; // points of 100 this part is worth
};

export type ScoreResult =
  | { scoreable: false; reason: string }
  | {
      scoreable: true;
      parts: ScorePart[];
      supervisorScore: number | null;
      logbookScore: number | null;
      unitEvaluationScore: number | null;
      hoursScore: number | null;
      breakdown: ScoreBreakdown | null;
      // Points earned so far, out of 100. Final once complete.
      computedFinalScore: number;
      // The placement's results are all in (the final evaluation is
      // submitted, or the placement has ended when that isn't counted).
      complete: boolean;
      passed: boolean;
      passThreshold: number;
      // Approved hours and cases still short of the rotation's requirement;
      // a rotation can't pass until this is empty.
      requirementsMissing: string[];
    };

export async function computeRotationScore(rotationId: string, now = new Date()): Promise<ScoreResult> {
  const rotation = await prisma.rotation.findUnique({
    where: { id: rotationId },
    include: {
      program: {
        include: { scoringConfig: true, requiredCompetencies: true, disciplineTemplate: true },
      },
    },
  });
  if (!rotation) return { scoreable: false, reason: "Rotation not found." };

  // ── Final supervisor evaluation: average of the finalized ratings, each
  // converted from the programme's scale to a percentage. ──
  const evaluation = await prisma.competencyEvaluation.findFirst({
    where: { rotationId, studentId: rotation.studentId, status: "SUBMITTED" },
    include: { ratings: true, disciplineTemplate: true },
  });
  let supervisorScore: number | null = null;
  if (evaluation && evaluation.ratings.length > 0) {
    const rubric = parseRubric(evaluationTemplate(evaluation, rotation.program.disciplineTemplate).rubric);
    const percent = rubricPercent(evaluation.ratings, rubric);
    if (percent !== null) supervisorScore = clamp(percent, 0, 100);
  }

  // ── Logbook ──
  const [approvedCount, rejectedCount] = await Promise.all([
    prisma.logEntry.count({ where: { rotationId, status: "APPROVED" } }),
    prisma.logEntry.count({ where: { rotationId, status: "REJECTED" } }),
  ]);
  const decidedCount = approvedCount + rejectedCount;

  let logbookScore: number | null = null;
  let breakdown: ScoreBreakdown | null = null;
  // The logbook starts counting once a supervisor has decided a case.
  if (decidedCount > 0) {
    const requiredCompetencyIds = rotation.program.requiredCompetencies.map((r) => r.competencyId);
    let competencyCoverageScore = 100; // nothing required = vacuously covered
    if (requiredCompetencyIds.length > 0) {
      const coveredLinks = await prisma.logEntryCompetency.findMany({
        where: {
          competencyId: { in: requiredCompetencyIds },
          logEntry: { rotationId, status: "APPROVED" },
        },
        select: { competencyId: true },
        distinct: ["competencyId"],
      });
      competencyCoverageScore = (coveredLinks.length / requiredCompetencyIds.length) * 100;
    }

    const approvalRateScore = (approvedCount / decidedCount) * 100;

    const submittedEntries = await prisma.logEntry.findMany({
      where: { rotationId, submittedAt: { not: null } },
      select: { occurredAt: true, submittedAt: true },
    });
    let timelinessScore = 0;
    if (submittedEntries.length > 0) {
      const onTimeCount = submittedEntries.filter(
        (e) => e.submittedAt!.getTime() - e.occurredAt.getTime() <= TIMELINESS_WINDOW_MS
      ).length;
      timelinessScore = (onTimeCount / submittedEntries.length) * 100;
    }

    const approvedEntries = await prisma.logEntry.findMany({
      where: { rotationId, status: "APPROVED" },
      select: { subjective: true, objectiveFindings: true, assessment: true, plan: true },
    });
    let completenessScore = 0;
    if (approvedEntries.length > 0) {
      completenessScore = (approvedEntries.filter(isSoapComplete).length / approvedEntries.length) * 100;
    }

    breakdown = { competencyCoverageScore, approvalRateScore, timelinessScore, completenessScore };
    logbookScore = clamp(
      competencyCoverageScore * LOGBOOK_SUBWEIGHTS.competencyCoverage +
        approvalRateScore * LOGBOOK_SUBWEIGHTS.approvalRate +
        timelinessScore * LOGBOOK_SUBWEIGHTS.timeliness +
        completenessScore * LOGBOOK_SUBWEIGHTS.soapCompleteness,
      0,
      100
    );
  }

  // ── Weekly ward evaluations ──
  const unitEvaluations = await prisma.unitEvaluationRequest.findMany({
    where: { rotationId, status: "COMPLETED" },
    select: { ratings: true },
  });
  const unitEvaluationScore = unitEvaluationPercent(unitEvaluations.map((u) => u.ratings));

  // ── Hours ──
  const approvedHoursAgg = await prisma.timesheetEntry.aggregate({
    where: { rotationId, status: "APPROVED" },
    _sum: { hours: true },
  });
  const approvedHours = approvedHoursAgg._sum.hours ?? 0;
  const requiredHours = rotation.minHoursOverride ?? rotation.program.defaultMinHours;
  let hoursScore: number | null = null;
  if (requiredHours !== null && requiredHours > 0) {
    hoursScore = approvedHours > 0 ? clamp((approvedHours / requiredHours) * 100, 0, 100) : null;
  } else if (approvedHours > 0) {
    hoursScore = 100; // nothing required: any approved hours fill the part
  }

  const weights = resolveWeights(rotation.program.scoringConfig);
  const percents: Record<ScorePartKey, number | null> = {
    supervisor: supervisorScore,
    logbook: logbookScore,
    unitEvaluation: unitEvaluationScore,
    hours: hoursScore,
  };
  const parts: ScorePart[] = SCORE_PARTS.map(({ key, label }) => {
    const weight = weights[key];
    const percent = percents[key];
    return {
      key,
      label,
      weight,
      percent,
      max: weight * 100,
      earned: percent === null ? 0 : (percent * weight),
    };
  });

  const computedFinalScore = clamp(
    parts.reduce((sum, p) => sum + p.earned, 0),
    0,
    100
  );

  const complete =
    weights.supervisor > 0 ? supervisorScore !== null : rotation.endDate.getTime() < now.getTime();

  const passThreshold = rotation.program.scoringConfig?.passThreshold ?? DEFAULT_PASS_THRESHOLD;
  const requirements = checkRequirements({
    approvedHours,
    requiredHours,
    approvedCases: approvedCount,
    requiredCases: rotation.minCasesOverride ?? rotation.program.defaultMinCases,
  });

  return {
    scoreable: true,
    parts,
    supervisorScore,
    logbookScore,
    unitEvaluationScore,
    hoursScore,
    breakdown,
    computedFinalScore,
    complete,
    passed: complete && computedFinalScore >= passThreshold && requirements.met,
    passThreshold,
    requirementsMissing: requirements.missing,
  };
}

// Recompute a placement's stored score from its latest results. Runs as
// results come in (a case decided, hours approved, a ward evaluation or the
// final evaluation submitted), so the score builds up without anyone
// pressing a button. A coordinator's override stays in effect unless
// clearOverride is set (the Recalculate button), since it was a decision
// about the final result.
export async function refreshRotationScore(
  rotationId: string,
  { clearOverride = false }: { clearOverride?: boolean } = {}
): Promise<ScoreResult> {
  const result = await computeRotationScore(rotationId);
  if (!result.scoreable) return result;

  const rotation = await prisma.rotation.findUnique({ where: { id: rotationId }, select: { studentId: true } });
  if (!rotation) return result;

  const computed = {
    supervisorScore: result.supervisorScore,
    logbookScore: result.logbookScore,
    unitEvaluationScore: result.unitEvaluationScore,
    hoursScore: result.hoursScore,
    logbookCaseCoverageScore: result.breakdown?.competencyCoverageScore ?? null,
    logbookApprovalRateScore: result.breakdown?.approvalRateScore ?? null,
    logbookTimelinessScore: result.breakdown?.timelinessScore ?? null,
    logbookCompletenessScore: result.breakdown?.completenessScore ?? null,
    computedFinalScore: result.computedFinalScore,
    complete: result.complete,
    computedAt: new Date(),
  };
  const final = { finalScore: result.computedFinalScore, passed: result.passed };

  const existing = await prisma.rotationScore.findUnique({
    where: { rotationId },
    select: { isOverridden: true },
  });
  const keepOverride = !!existing?.isOverridden && !clearOverride;

  await prisma.rotationScore.upsert({
    where: { rotationId },
    create: { rotationId, studentId: rotation.studentId, ...computed, ...final },
    update: keepOverride
      ? computed
      : { ...computed, ...final, isOverridden: false, overrideReason: null, overriddenById: null, overriddenAt: null },
  });
  return result;
}

// The same, but never lets a scoring problem break the action that
// triggered it: the result the user acted on is already saved.
export async function refreshRotationScoreQuietly(rotationId: string): Promise<void> {
  try {
    await refreshRotationScore(rotationId);
  } catch (err) {
    console.error("[score] refresh failed:", err);
  }
}

// After a programme's weights change, bring every placement's score in line.
export async function refreshProgramScores(programId: string): Promise<void> {
  const rotations = await prisma.rotation.findMany({ where: { programId }, select: { id: true } });
  for (const { id } of rotations) await refreshRotationScoreQuietly(id);
}
