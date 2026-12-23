-- AlterTable
ALTER TABLE "AiDraft" ADD COLUMN     "meta" JSONB,
ADD COLUMN     "sendError" TEXT;

-- AlterTable
ALTER TABLE "AiSettings" ADD COLUMN     "feeRecovery" JSONB;

-- CreateIndex
CREATE INDEX "AiDraft_institutionId_feature_status_idx" ON "AiDraft"("institutionId", "feature", "status");

