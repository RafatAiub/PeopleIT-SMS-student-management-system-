-- CreateTable
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filters" JSONB,
    "columns" JSONB,
    "sort" JSONB,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SavedView_institutionId_entity_idx" ON "SavedView"("institutionId", "entity");

-- CreateIndex
CREATE INDEX "SavedView_institutionId_userId_idx" ON "SavedView"("institutionId", "userId");

