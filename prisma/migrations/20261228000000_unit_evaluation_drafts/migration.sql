-- Unit evaluation links no longer expire, and the evaluator's answers are
-- saved as they go so they can stop and come back to the same link.

-- DropIndex
DROP INDEX "UnitEvaluationRequest_status_expiresAt_idx";

-- AlterTable
ALTER TABLE "UnitEvaluationRequest" DROP COLUMN "expiresAt",
ADD COLUMN     "draft" JSONB,
ADD COLUMN     "draftSavedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "UnitEvaluationRequest_status_idx" ON "UnitEvaluationRequest"("status");
