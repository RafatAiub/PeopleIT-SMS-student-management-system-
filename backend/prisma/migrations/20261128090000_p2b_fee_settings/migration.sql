-- AlterTable
ALTER TABLE "StudentFeeSettings" ADD COLUMN     "discountLimitMode" TEXT NOT NULL DEFAULT 'NONE',
ADD COLUMN     "discountLimitValue" DECIMAL(12,2),
ADD COLUMN     "discountRequireApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "guardianInvoiceTemplateBn" TEXT,
ADD COLUMN     "guardianInvoiceTemplateEn" TEXT,
ADD COLUMN     "guardianNotifyLanguage" TEXT NOT NULL DEFAULT 'BN',
ADD COLUMN     "guardianPaymentTemplateBn" TEXT,
ADD COLUMN     "guardianPaymentTemplateEn" TEXT,
ADD COLUMN     "notifyGuardianEmailOnInvoice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notifyGuardianOnPayment" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notifyGuardianSmsOnInvoice" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "FeeDiscountRequest" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requestedByUserId" TEXT NOT NULL,
    "decidedByUserId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "appliedAmount" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeDiscountRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeeDiscountRequest_institutionId_status_createdAt_idx" ON "FeeDiscountRequest"("institutionId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "FeeDiscountRequest_invoiceId_idx" ON "FeeDiscountRequest"("invoiceId");

