-- CreateTable
CREATE TABLE "AiSettings" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "institutionId" TEXT,
    "tasks" JSONB NOT NULL DEFAULT '{}',
    "monthlyRequestCap" INTEGER,
    "monthlyTokenCap" INTEGER,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiUsageLog" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "userId" TEXT,
    "task" TEXT NOT NULL,
    "feature" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "success" BOOLEAN NOT NULL,
    "errorCode" TEXT,
    "estimatedCostUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "qualityFlag" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiSettings_scopeKey_key" ON "AiSettings"("scopeKey");

-- CreateIndex
CREATE UNIQUE INDEX "AiSettings_institutionId_key" ON "AiSettings"("institutionId");

-- CreateIndex
CREATE INDEX "AiUsageLog_institutionId_createdAt_idx" ON "AiUsageLog"("institutionId", "createdAt");

-- CreateIndex
CREATE INDEX "AiUsageLog_institutionId_task_createdAt_idx" ON "AiUsageLog"("institutionId", "task", "createdAt");

-- AddForeignKey
ALTER TABLE "AiSettings" ADD CONSTRAINT "AiSettings_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiUsageLog" ADD CONSTRAINT "AiUsageLog_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

