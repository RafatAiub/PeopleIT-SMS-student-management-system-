-- CreateEnum
CREATE TYPE "TutorSessionStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TutorPayoutStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');

-- CreateEnum
CREATE TYPE "TutorPayoutMethod" AS ENUM ('CASH', 'BKASH', 'NAGAD', 'BANK');

-- CreateTable
CREATE TABLE "TutorSession" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "tutorUserId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "topic" TEXT,
    "note" TEXT,
    "status" "TutorSessionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TutorSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TutorPayout" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "tutorUserId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "adjustments" JSONB NOT NULL DEFAULT '[]',
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "TutorPayoutStatus" NOT NULL DEFAULT 'DRAFT',
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidById" TEXT,
    "paidAt" DATE,
    "method" "TutorPayoutMethod",
    "reference" TEXT,
    "ledgerEntryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TutorPayout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TutorSession_institutionId_date_idx" ON "TutorSession"("institutionId", "date");

-- CreateIndex
CREATE INDEX "TutorSession_institutionId_tutorUserId_date_idx" ON "TutorSession"("institutionId", "tutorUserId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "TutorSession_institutionId_batchId_tutorUserId_date_startTi_key" ON "TutorSession"("institutionId", "batchId", "tutorUserId", "date", "startTime");

-- CreateIndex
CREATE UNIQUE INDEX "TutorPayout_ledgerEntryId_key" ON "TutorPayout"("ledgerEntryId");

-- CreateIndex
CREATE INDEX "TutorPayout_institutionId_month_idx" ON "TutorPayout"("institutionId", "month");

-- CreateIndex
CREATE UNIQUE INDEX "TutorPayout_institutionId_tutorUserId_month_key" ON "TutorPayout"("institutionId", "tutorUserId", "month");

