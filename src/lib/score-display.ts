import { SCORE_PARTS, type ScorePartKey } from "@/lib/score-parts";

type StoredScore = {
  supervisorScore: number | null;
  logbookScore: number | null;
  unitEvaluationScore: number | null;
  hoursScore: number | null;
  finalScore: number;
  complete: boolean;
  passed: boolean;
  isOverridden: boolean;
};

export type DisplayPart = { key: ScorePartKey; label: string; percent: number | null; earned: number; max: number };

const PERCENT_FIELD: Record<ScorePartKey, keyof StoredScore> = {
  supervisor: "supervisorScore",
  logbook: "logbookScore",
  unitEvaluation: "unitEvaluationScore",
  hours: "hoursScore",
};

// A stored score's parts, with the points each has earned towards 100.
// Parts the programme doesn't count (0%) are left out.
export function displayParts(score: StoredScore, weights: Record<ScorePartKey, number>): DisplayPart[] {
  return SCORE_PARTS.filter((p) => weights[p.key] > 0).map((p) => {
    const percent = score[PERCENT_FIELD[p.key]] as number | null;
    const max = weights[p.key] * 100;
    return { key: p.key, label: p.label, percent, max, earned: percent === null ? 0 : (percent * weights[p.key]) };
  });
}

export const fmtPoints = (n: number) => (Math.round(n * 10) / 10).toString();

// One line for lists: "So far 38.5 of 100" while results are coming in,
// "87.3% · Pass" once final.
export function scoreSummary(score: StoredScore): string {
  if (!score.complete) return `Score so far ${fmtPoints(score.finalScore)} of 100`;
  return `${score.finalScore.toFixed(1)}% · ${score.passed ? "Pass" : "Fail"}${score.isOverridden ? " (overridden)" : ""}`;
}
