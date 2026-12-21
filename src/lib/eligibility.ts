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

export type Readiness = {
  placements: number;
  finished: number;
  hours: number;
  requiredHours: number;
  cases: number;
  requiredCases: number;
  missingEvaluations: number;
  // Plain-language reasons the record isn't complete; empty when it is.
  issues: string[];
};

const hoursText = (h: number) => (Number.isInteger(h) ? `${h}` : h.toFixed(1));

// `rotations` excludes cancelled placements. A placement counts as finished
// once its end date is before `today`.
export function assessReadiness(rotations: RotationFacts[], today: Date): Readiness {
  const finished = rotations.filter((r) => r.endDate < today);
  const sum = (f: (r: RotationFacts) => number) => rotations.reduce((t, r) => t + f(r), 0);
  const hours = sum((r) => r.hours);
  const cases = sum((r) => r.cases);
  const requiredHours = sum((r) => r.requiredHours ?? 0);
  const requiredCases = sum((r) => r.requiredCases ?? 0);
  const missingEvaluations = finished.filter((r) => !r.evaluated).length;
  const unfinished = rotations.length - finished.length;

  const issues: string[] = [];
  if (rotations.length === 0) issues.push("No clinical placements recorded");
  if (unfinished > 0) issues.push(`${unfinished} placement${unfinished === 1 ? "" : "s"} not finished`);
  if (hours < requiredHours) issues.push(`${hoursText(hours)} of ${hoursText(requiredHours)} hours approved`);
  if (cases < requiredCases) issues.push(`${cases} of ${requiredCases} cases approved`);
  if (missingEvaluations > 0) {
    issues.push(`${missingEvaluations} supervisor evaluation${missingEvaluations === 1 ? "" : "s"} missing`);
  }
  return { placements: rotations.length, finished: finished.length, hours, requiredHours, cases, requiredCases, missingEvaluations, issues };
}
