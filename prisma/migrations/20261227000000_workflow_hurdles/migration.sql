-- CreateEnum
CREATE TYPE "CouncilDecision" AS ENUM ('PENDING', 'REGISTERED', 'QUERIED', 'NOT_ACCEPTED');

-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "regulatoryBody" TEXT,
ADD COLUMN     "totalMinCases" INTEGER,
ADD COLUMN     "totalMinHours" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "StudentProfile" ADD COLUMN     "priorCases" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "priorHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "priorNote" TEXT,
ADD COLUMN     "priorPlacements" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "priorRecordedAt" TIMESTAMP(3),
ADD COLUMN     "priorRecordedById" TEXT;

-- AlterTable
ALTER TABLE "EligibilityLetter" ADD COLUMN     "councilDecidedAt" TIMESTAMP(3),
ADD COLUMN     "councilDecidedById" TEXT,
ADD COLUMN     "councilDecision" "CouncilDecision" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "councilNote" TEXT,
ADD COLUMN     "priorCases" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "priorHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "priorPlacements" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sittingId" TEXT;

-- CreateTable
CREATE TABLE "CoordinatorProgramme" (
    "id" TEXT NOT NULL,
    "coordinatorProfileId" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoordinatorProgramme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExaminationSitting" (
    "id" TEXT NOT NULL,
    "regulatoryBody" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExaminationSitting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoordinatorProgramme_programId_idx" ON "CoordinatorProgramme"("programId");

-- CreateIndex
CREATE UNIQUE INDEX "CoordinatorProgramme_coordinatorProfileId_programId_key" ON "CoordinatorProgramme"("coordinatorProfileId", "programId");

-- CreateIndex
CREATE UNIQUE INDEX "ExaminationSitting_regulatoryBody_name_key" ON "ExaminationSitting"("regulatoryBody", "name");

-- AddForeignKey
ALTER TABLE "EligibilityLetter" ADD CONSTRAINT "EligibilityLetter_sittingId_fkey" FOREIGN KEY ("sittingId") REFERENCES "ExaminationSitting"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordinatorProgramme" ADD CONSTRAINT "CoordinatorProgramme_coordinatorProfileId_fkey" FOREIGN KEY ("coordinatorProfileId") REFERENCES "CoordinatorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoordinatorProgramme" ADD CONSTRAINT "CoordinatorProgramme_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Every coordinator already works in their current programme.
INSERT INTO "CoordinatorProgramme" ("id", "coordinatorProfileId", "programId", "createdAt")
SELECT gen_random_uuid()::text, "id", "programId", CURRENT_TIMESTAMP FROM "CoordinatorProfile"
ON CONFLICT DO NOTHING;

-- A programme that already issued eligibility letters keeps that council.
UPDATE "Program" p SET "regulatoryBody" = (
  SELECT l."regulatoryBody" FROM "EligibilityLetter" l WHERE l."programId" = p.id ORDER BY l."createdAt" DESC LIMIT 1
)
WHERE p."regulatoryBody" IS NULL AND EXISTS (SELECT 1 FROM "EligibilityLetter" l WHERE l."programId" = p.id);
