-- CreateTable
CREATE TABLE "FeeManualPaySettings" (
    "institutionId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "bkashNumber" TEXT,
    "nagadNumber" TEXT,
    "rocketNumber" TEXT,
    "instructions" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeManualPaySettings_pkey" PRIMARY KEY ("institutionId")
);

-- CreateTable
CREATE TABLE "StudentFeeSubmission" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "provider" "ManualPayProvider" NOT NULL,
    "senderNumber" TEXT NOT NULL,
    "trxId" TEXT NOT NULL,
    "trxKey" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "screenshotUrl" TEXT,
    "note" TEXT,
    "status" "ManualPayStatus" NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "submittedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "paymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentFeeSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudentFeeSubmission_paymentId_key" ON "StudentFeeSubmission"("paymentId");

-- CreateIndex
CREATE INDEX "StudentFeeSubmission_institutionId_status_idx" ON "StudentFeeSubmission"("institutionId", "status");

-- CreateIndex
CREATE INDEX "StudentFeeSubmission_institutionId_studentId_idx" ON "StudentFeeSubmission"("institutionId", "studentId");

-- CreateIndex
CREATE INDEX "StudentFeeSubmission_invoiceId_idx" ON "StudentFeeSubmission"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "StudentFeeSubmission_provider_trxKey_key" ON "StudentFeeSubmission"("provider", "trxKey");

-- AddForeignKey
ALTER TABLE "FeeManualPaySettings" ADD CONSTRAINT "FeeManualPaySettings_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentFeeSubmission" ADD CONSTRAINT "StudentFeeSubmission_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentFeeSubmission" ADD CONSTRAINT "StudentFeeSubmission_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

