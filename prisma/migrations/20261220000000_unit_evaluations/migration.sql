-- CreateEnum
CREATE TYPE "UnitEvaluationStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED', 'VOIDED');

-- AlterTable
ALTER TABLE "SupervisorReview" ADD COLUMN     "unitEvaluationRequestId" TEXT,
ALTER COLUMN "supervisorId" DROP NOT NULL;

-- CreateTable
CREATE TABLE "UnitEvaluationRequest" (
    "id" TEXT NOT NULL,
    "rotationId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "unitName" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "evaluatorName" TEXT NOT NULL,
    "evaluatorEmail" TEXT NOT NULL,
    "status" "UnitEvaluationStatus" NOT NULL DEFAULT 'PENDING',
    "linkVersion" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastSentAt" TIMESTAMP(3),
    "reminderSentAt" TIMESTAMP(3),
    "requestIp" TEXT,
    "requestUserAgent" TEXT,
    "completedAt" TIMESTAMP(3),
    "evaluatorFullName" TEXT,
    "evaluatorRank" TEXT,
    "evaluatorPin" TEXT,
    "ratings" JSONB,
    "comments" TEXT,
    "submitIp" TEXT,
    "submitUserAgent" TEXT,
    "flags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "flagsCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnitEvaluationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "UnitEvaluationRequest_rotationId_idx" ON "UnitEvaluationRequest"("rotationId");

-- CreateIndex
CREATE INDEX "UnitEvaluationRequest_studentId_idx" ON "UnitEvaluationRequest"("studentId");

-- CreateIndex
CREATE INDEX "UnitEvaluationRequest_evaluatorEmail_idx" ON "UnitEvaluationRequest"("evaluatorEmail");

-- CreateIndex
CREATE INDEX "UnitEvaluationRequest_status_expiresAt_idx" ON "UnitEvaluationRequest"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "SupervisorReview_unitEvaluationRequestId_idx" ON "SupervisorReview"("unitEvaluationRequestId");

-- AddForeignKey
ALTER TABLE "UnitEvaluationRequest" ADD CONSTRAINT "UnitEvaluationRequest_rotationId_fkey" FOREIGN KEY ("rotationId") REFERENCES "Rotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnitEvaluationRequest" ADD CONSTRAINT "UnitEvaluationRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupervisorReview" ADD CONSTRAINT "SupervisorReview_unitEvaluationRequestId_fkey" FOREIGN KEY ("unitEvaluationRequestId") REFERENCES "UnitEvaluationRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

