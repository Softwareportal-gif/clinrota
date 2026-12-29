-- A placement's score builds up from four parts as their results come in.
ALTER TABLE "ScoringConfig" ADD COLUMN "unitEvaluationWeight" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "hoursWeight" DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE "RotationScore" ALTER COLUMN "supervisorScore" DROP NOT NULL,
ALTER COLUMN "logbookScore" DROP NOT NULL,
ALTER COLUMN "logbookCaseCoverageScore" DROP NOT NULL,
ALTER COLUMN "logbookApprovalRateScore" DROP NOT NULL,
ALTER COLUMN "logbookTimelinessScore" DROP NOT NULL,
ALTER COLUMN "logbookCompletenessScore" DROP NOT NULL,
ADD COLUMN "unitEvaluationScore" DOUBLE PRECISION,
ADD COLUMN "hoursScore" DOUBLE PRECISION,
ADD COLUMN "complete" BOOLEAN NOT NULL DEFAULT true;
