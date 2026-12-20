-- CreateEnum
CREATE TYPE "PlacementProposalStatus" AS ENUM ('PROPOSED', 'POSTED', 'REMOVED');

-- CreateEnum
CREATE TYPE "PlacementChoiceSource" AS ENUM ('SHEET', 'PORTAL', 'NONE');

-- CreateTable
CREATE TABLE "PlacementBatch" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "cohortId" TEXT,
    "createdById" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "skippedRows" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementProposal" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "clinicalSiteId" TEXT,
    "supervisorId" TEXT,
    "status" "PlacementProposalStatus" NOT NULL DEFAULT 'PROPOSED',
    "choiceSource" "PlacementChoiceSource" NOT NULL,
    "choices" TEXT[],
    "choiceRank" INTEGER,
    "priorityAt" TIMESTAMP(3) NOT NULL,
    "drawOrder" INTEGER NOT NULL,
    "rotationId" TEXT,
    "postedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementProposal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlacementBatch_programId_createdAt_idx" ON "PlacementBatch"("programId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementProposal_rotationId_key" ON "PlacementProposal"("rotationId");

-- CreateIndex
CREATE INDEX "PlacementProposal_batchId_clinicalSiteId_idx" ON "PlacementProposal"("batchId", "clinicalSiteId");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementProposal_batchId_studentId_key" ON "PlacementProposal"("batchId", "studentId");

-- AddForeignKey
ALTER TABLE "PlacementBatch" ADD CONSTRAINT "PlacementBatch_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementBatch" ADD CONSTRAINT "PlacementBatch_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementBatch" ADD CONSTRAINT "PlacementBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementProposal" ADD CONSTRAINT "PlacementProposal_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "PlacementBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementProposal" ADD CONSTRAINT "PlacementProposal_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementProposal" ADD CONSTRAINT "PlacementProposal_clinicalSiteId_fkey" FOREIGN KEY ("clinicalSiteId") REFERENCES "ClinicalSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementProposal" ADD CONSTRAINT "PlacementProposal_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "SupervisorProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementProposal" ADD CONSTRAINT "PlacementProposal_rotationId_fkey" FOREIGN KEY ("rotationId") REFERENCES "Rotation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

