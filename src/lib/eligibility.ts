// Whether a student's clinical record is complete enough for an
// eligibility letter. Kept free of the database so it can be tested.

export type RotationFacts = {
  endDate: Date;
  requiredHours: number | null;
  requiredCases: number | null;
  hours: number;
  cases: number;
  evaluated: boolean;
};

// Training completed before the school joined Praxxt, certified by the
// school rather than approved on Praxxt.
export type PriorRecord = { placements: number; hours: number; cases: number };

export type ProgrammeTotals = { minHours: number | null; minCases: number | null };

export type Readiness = {
  placements: number;
  finished: number;
  hours: number;
  requiredHours: number;
  cases: number;
  requiredCases: number;
  missingEvaluations: number;
  prior: PriorRecord;
  // Plain-language reasons the record isn't complete; empty when it is.
  issues: string[];
};

const NO_PRIOR: PriorRecord = { placements: 0, hours: 0, cases: 0 };
const NO_TOTALS: ProgrammeTotals = { minHours: null, minCases: null };

export const hoursText = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

// `rotations` excludes cancelled placements. A placement counts as finished
// once its end date is before `today`. The required totals are the larger
// of the placements' own minimums added up and the programme-wide total.
export function assessReadiness(
  rotations: RotationFacts[],
  today: Date,
  prior: PriorRecord = NO_PRIOR,
  totals: ProgrammeTotals = NO_TOTALS
): Readiness {
  const finished = rotations.filter((r) => r.endDate < today);
  const sum = (f: (r: RotationFacts) => number) => rotations.reduce((t, r) => t + f(r), 0);
  const hours = sum((r) => r.hours) + prior.hours;
  const cases = sum((r) => r.cases) + prior.cases;
  const requiredHours = Math.max(sum((r) => r.requiredHours ?? 0), totals.minHours ?? 0);
  const requiredCases = Math.max(sum((r) => r.requiredCases ?? 0), totals.minCases ?? 0);
  const missingEvaluations = finished.filter((r) => !r.evaluated).length;
  const unfinished = rotations.length - finished.length;
  const hasPrior = prior.placements > 0 || prior.hours > 0 || prior.cases > 0;

  const issues: string[] = [];
  if (rotations.length === 0 && !hasPrior) issues.push("No clinical placements recorded");
  if (unfinished > 0) issues.push(`${unfinished} placement${unfinished === 1 ? "" : "s"} not finished`);
  if (hours < requiredHours) issues.push(`${hoursText(hours)} of ${hoursText(requiredHours)} hours approved`);
  if (cases < requiredCases) issues.push(`${cases} of ${requiredCases} cases approved`);
  if (missingEvaluations > 0) {
    issues.push(`${missingEvaluations} supervisor evaluation${missingEvaluations === 1 ? "" : "s"} missing`);
  }
  return {
    placements: rotations.length + prior.placements,
    finished: finished.length + prior.placements,
    hours,
    requiredHours,
    cases,
    requiredCases,
    missingEvaluations,
    prior,
    issues,
  };
}
