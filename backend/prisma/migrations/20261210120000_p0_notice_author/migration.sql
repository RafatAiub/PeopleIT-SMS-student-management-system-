-- B003: notice author (additive). Null for notices written before this change.
-- AlterTable
ALTER TABLE "Notice" ADD COLUMN     "createdById" TEXT;

-- CreateIndex
CREATE INDEX "Notice_createdById_idx" ON "Notice"("createdById");
