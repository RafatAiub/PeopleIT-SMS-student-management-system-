-- CreateEnum
CREATE TYPE "ManualPayProvider" AS ENUM ('BKASH', 'NAGAD', 'ROCKET');

-- CreateEnum
CREATE TYPE "ManualPayKind" AS ENUM ('INVOICE', 'SMS_PACK');

-- CreateEnum
CREATE TYPE "ManualPayStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "PlatformManualPaySettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "bkashNumber" TEXT,
    "bkashType" TEXT,
    "nagadNumber" TEXT,
    "nagadType" TEXT,
    "rocketNumber" TEXT,
    "rocketType" TEXT,
    "instructionsEn" TEXT,
    "instructionsBn" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformManualPaySettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManualPaymentSubmission" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "kind" "ManualPayKind" NOT NULL,
    "invoiceId" TEXT,
    "invoiceNumber" TEXT,
    "packId" TEXT,
    "packName" TEXT,
    "packUnits" INTEGER,
    "provider" "ManualPayProvider" NOT NULL,
    "receiverNumber" TEXT,
    "receiverType" TEXT,
    "senderNumber" TEXT NOT NULL,
    "trxId" TEXT NOT NULL,
    "trxKey" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "expectedAmount" DECIMAL(12,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "screenshotUrl" TEXT,
    "note" TEXT,
    "status" "ManualPayStatus" NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "reviewNote" TEXT,
    "creditedAmount" DECIMAL(12,2),
    "platformPaymentId" TEXT,
    "smsPurchaseId" TEXT,
    "submittedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManualPaymentSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ManualPaymentSubmission_platformPaymentId_key" ON "ManualPaymentSubmission"("platformPaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "ManualPaymentSubmission_smsPurchaseId_key" ON "ManualPaymentSubmission"("smsPurchaseId");

-- CreateIndex
CREATE INDEX "ManualPaymentSubmission_status_createdAt_idx" ON "ManualPaymentSubmission"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ManualPaymentSubmission_institutionId_createdAt_idx" ON "ManualPaymentSubmission"("institutionId", "createdAt");

-- CreateIndex
CREATE INDEX "ManualPaymentSubmission_invoiceId_idx" ON "ManualPaymentSubmission"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "ManualPaymentSubmission_provider_trxKey_key" ON "ManualPaymentSubmission"("provider", "trxKey");

-- AddForeignKey
ALTER TABLE "ManualPaymentSubmission" ADD CONSTRAINT "ManualPaymentSubmission_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

