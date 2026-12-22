-- AlterTable
ALTER TABLE "User" ADD COLUMN     "twoStepBackupCodes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "twoStepEnabledAt" TIMESTAMP(3),
ADD COLUMN     "twoStepKey" TEXT,
ADD COLUMN     "twoStepLastStep" INTEGER,
ADD COLUMN     "twoStepPendingKey" TEXT;

