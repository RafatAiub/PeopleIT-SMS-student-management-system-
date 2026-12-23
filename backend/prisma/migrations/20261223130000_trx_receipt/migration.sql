-- AlterTable
ALTER TABLE "ManualPaymentSubmission" ADD COLUMN     "formatWarning" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "StudentFeeSubmission" ADD COLUMN     "formatWarning" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "screenshotFileId" TEXT;

