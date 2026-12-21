-- CreateEnum
CREATE TYPE "EligibilityLetterStatus" AS ENUM ('ISSUED', 'REVOKED');

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'ACADEMIC_COORDINATOR';

-- AlterTable
ALTER TABLE "CoordinatorProfile" ADD COLUMN     "issuesEligibility" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "EligibilityLetter" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "regulatoryBody" TEXT NOT NULL,
    "examination" TEXT NOT NULL,
    "completedOn" TIMESTAMP(3) NOT NULL,
    "reference" TEXT NOT NULL,
    "verifyCode" TEXT NOT NULL,
    "status" "EligibilityLetterStatus" NOT NULL DEFAULT 'ISSUED',
    "placements" INTEGER NOT NULL,
    "clinicalHours" DOUBLE PRECISION NOT NULL,
    "approvedCases" INTEGER NOT NULL,
    "issuedById" TEXT NOT NULL,
    "signatoryName" TEXT NOT NULL,
    "signatoryTitle" TEXT NOT NULL,
    "signatoryPhone" TEXT,
    "signatoryEmail" TEXT NOT NULL,
    "signatureDataUrl" TEXT,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "revokeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EligibilityLetter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EligibilityLetter_reference_key" ON "EligibilityLetter"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "EligibilityLetter_verifyCode_key" ON "EligibilityLetter"("verifyCode");

-- CreateIndex
CREATE INDEX "EligibilityLetter_studentId_idx" ON "EligibilityLetter"("studentId");

-- CreateIndex
CREATE INDEX "EligibilityLetter_regulatoryBody_status_idx" ON "EligibilityLetter"("regulatoryBody", "status");

-- AddForeignKey
ALTER TABLE "EligibilityLetter" ADD CONSTRAINT "EligibilityLetter_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityLetter" ADD CONSTRAINT "EligibilityLetter_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EligibilityLetter" ADD CONSTRAINT "EligibilityLetter_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "CoordinatorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

