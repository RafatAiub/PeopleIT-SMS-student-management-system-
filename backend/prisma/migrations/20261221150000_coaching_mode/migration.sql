-- Coaching mode (gap review B): batches, enrolments, enrolment -> invoice map, SMS follow-up stamps. Additive only.
-- CreateTable
CREATE TABLE "CoachingBatch" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "course" TEXT NOT NULL,
    "subjectId" TEXT,
    "teacherId" TEXT,
    "days" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "startTime" TEXT,
    "endTime" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "seatLimit" INTEGER,
    "feeAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "feeType" TEXT NOT NULL DEFAULT 'ONE_TIME',
    "instalments" JSONB,
    "feeCategoryId" TEXT,
    "tutorPayType" TEXT NOT NULL DEFAULT 'NONE',
    "tutorPayRate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "smsReminders" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoachingBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingEnrolment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "droppedAt" TIMESTAMP(3),
    "enquiryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoachingEnrolment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachingEnrolmentInvoice" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "enrolmentId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "dueReminderAt" TIMESTAMP(3),
    "overdueReminderAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachingEnrolmentInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CoachingBatch_institutionId_idx" ON "CoachingBatch"("institutionId");

-- CreateIndex
CREATE INDEX "CoachingBatch_institutionId_teacherId_idx" ON "CoachingBatch"("institutionId", "teacherId");

-- CreateIndex
CREATE INDEX "CoachingEnrolment_institutionId_studentId_idx" ON "CoachingEnrolment"("institutionId", "studentId");

-- CreateIndex
CREATE INDEX "CoachingEnrolment_institutionId_status_idx" ON "CoachingEnrolment"("institutionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CoachingEnrolment_batchId_studentId_key" ON "CoachingEnrolment"("batchId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachingEnrolmentInvoice_invoiceId_key" ON "CoachingEnrolmentInvoice"("invoiceId");

-- CreateIndex
CREATE INDEX "CoachingEnrolmentInvoice_institutionId_dueDate_idx" ON "CoachingEnrolmentInvoice"("institutionId", "dueDate");

-- CreateIndex
CREATE INDEX "CoachingEnrolmentInvoice_institutionId_idx" ON "CoachingEnrolmentInvoice"("institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachingEnrolmentInvoice_enrolmentId_seq_key" ON "CoachingEnrolmentInvoice"("enrolmentId", "seq");

-- AddForeignKey
ALTER TABLE "CoachingEnrolment" ADD CONSTRAINT "CoachingEnrolment_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "CoachingBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachingEnrolmentInvoice" ADD CONSTRAINT "CoachingEnrolmentInvoice_enrolmentId_fkey" FOREIGN KEY ("enrolmentId") REFERENCES "CoachingEnrolment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

