-- AlterTable
ALTER TABLE "CompetencyEvaluation" ADD COLUMN     "disciplineTemplateId" TEXT;

-- AlterTable
ALTER TABLE "DisciplineTemplate" ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "institutionId" TEXT,
ADD COLUMN     "sourceFileName" TEXT;

-- CreateIndex
CREATE INDEX "DisciplineTemplate_institutionId_idx" ON "DisciplineTemplate"("institutionId");

-- AddForeignKey
ALTER TABLE "DisciplineTemplate" ADD CONSTRAINT "DisciplineTemplate_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetencyEvaluation" ADD CONSTRAINT "CompetencyEvaluation_disciplineTemplateId_fkey" FOREIGN KEY ("disciplineTemplateId") REFERENCES "DisciplineTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Existing evaluations were graded on their programme's criteria at the time.
UPDATE "CompetencyEvaluation" e
SET "disciplineTemplateId" = p."disciplineTemplateId"
FROM "Rotation" r
JOIN "Program" p ON p."id" = r."programId"
WHERE r."id" = e."rotationId" AND e."disciplineTemplateId" IS NULL;
