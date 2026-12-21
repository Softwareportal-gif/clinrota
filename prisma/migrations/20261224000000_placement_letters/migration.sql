-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "letterRefPrefix" TEXT;

-- AlterTable
ALTER TABLE "PreferenceCycle" ADD COLUMN     "placementEnd" TIMESTAMP(3),
ADD COLUMN     "placementStart" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "CoordinatorProfile" ADD COLUMN     "letterTitle" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "signatureDataUrl" TEXT;

-- AlterTable
ALTER TABLE "PlacementBatch" ADD COLUMN     "preferenceCycleId" TEXT;

-- CreateTable
CREATE TABLE "PlacementLetter" (
    "id" TEXT NOT NULL,
    "programId" TEXT NOT NULL,
    "clinicalSiteId" TEXT NOT NULL,
    "supervisorId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "reference" TEXT NOT NULL,
    "verifyCode" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "signatoryName" TEXT NOT NULL,
    "signatoryTitle" TEXT NOT NULL,
    "signatoryPhone" TEXT,
    "signatoryEmail" TEXT NOT NULL,
    "signatureDataUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlacementLetter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlacementLetterStudent" (
    "letterId" TEXT NOT NULL,
    "rotationId" TEXT NOT NULL,

    CONSTRAINT "PlacementLetterStudent_pkey" PRIMARY KEY ("letterId","rotationId")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlacementLetter_reference_key" ON "PlacementLetter"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementLetter_verifyCode_key" ON "PlacementLetter"("verifyCode");

-- CreateIndex
CREATE INDEX "PlacementLetter_programId_createdAt_idx" ON "PlacementLetter"("programId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PlacementLetterStudent_rotationId_key" ON "PlacementLetterStudent"("rotationId");

-- AddForeignKey
ALTER TABLE "PlacementBatch" ADD CONSTRAINT "PlacementBatch_preferenceCycleId_fkey" FOREIGN KEY ("preferenceCycleId") REFERENCES "PreferenceCycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetter" ADD CONSTRAINT "PlacementLetter_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetter" ADD CONSTRAINT "PlacementLetter_clinicalSiteId_fkey" FOREIGN KEY ("clinicalSiteId") REFERENCES "ClinicalSite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetter" ADD CONSTRAINT "PlacementLetter_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "SupervisorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetter" ADD CONSTRAINT "PlacementLetter_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "CoordinatorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetterStudent" ADD CONSTRAINT "PlacementLetterStudent_letterId_fkey" FOREIGN KEY ("letterId") REFERENCES "PlacementLetter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementLetterStudent" ADD CONSTRAINT "PlacementLetterStudent_rotationId_fkey" FOREIGN KEY ("rotationId") REFERENCES "Rotation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

