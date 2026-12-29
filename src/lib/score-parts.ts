// The parts a placement's clinical score is built from. Each programme sets
// what share of 100 each part is worth (ScoringConfig). No server imports,
// so the settings form in the browser can share this list.
export const SCORE_PARTS = [
  {
    key: "logbook",
    label: "Logbook (cases)",
    field: "logbookWeightPercent",
    help: "Cases the supervisor approved, how promptly they were logged and how fully written up.",
  },
  {
    key: "unitEvaluation",
    label: "Weekly ward evaluations",
    field: "unitEvaluationWeightPercent",
    help: "The average of the evaluations ward in-charges fill in each week.",
  },
  {
    key: "supervisor",
    label: "Final supervisor evaluation",
    field: "supervisorWeightPercent",
    help: "The clinical supervisor's grading at the end of the placement.",
  },
  {
    key: "hours",
    label: "Hours / attendance",
    field: "hoursWeightPercent",
    help: "Approved hours as a share of the hours the placement requires.",
  },
] as const;

export type ScorePartKey = (typeof SCORE_PARTS)[number]["key"];
