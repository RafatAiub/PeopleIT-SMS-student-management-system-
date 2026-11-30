-- CreateEnum
CREATE TYPE "HifzDirection" AS ENUM ('FORWARD', 'BACKWARD');

-- CreateEnum
CREATE TYPE "HifzEnrollmentStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'LEFT');

-- CreateEnum
CREATE TYPE "HifzEntryType" AS ENUM ('SABAQ', 'SABQI', 'MANZIL');

-- CreateEnum
CREATE TYPE "HifzEntryStatus" AS ENUM ('DONE', 'NOT_READY', 'ABSENT');

-- CreateEnum
CREATE TYPE "HifzParaStatus" AS ENUM ('IN_PROGRESS', 'MEMORIZED', 'TESTED');

-- CreateTable
CREATE TABLE "HifzSettings" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HifzSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HifzHalaqa" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "branchId" TEXT,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "teacherId" TEXT,
    "scheduleNote" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HifzHalaqa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HifzEnrollment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "halaqaId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "direction" "HifzDirection" NOT NULL DEFAULT 'BACKWARD',
    "status" "HifzEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "completedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HifzEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HifzEntry" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "halaqaId" TEXT,
    "date" DATE NOT NULL,
    "type" "HifzEntryType" NOT NULL,
    "status" "HifzEntryStatus" NOT NULL DEFAULT 'DONE',
    "fromSurah" INTEGER,
    "fromAyah" INTEGER,
    "toSurah" INTEGER,
    "toAyah" INTEGER,
    "para" INTEGER,
    "pages" DOUBLE PRECISION,
    "lines" INTEGER,
    "mistakes" INTEGER NOT NULL DEFAULT 0,
    "hesitations" INTEGER NOT NULL DEFAULT 0,
    "grade" TEXT,
    "note" TEXT,
    "recordedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HifzEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HifzParaProgress" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "para" INTEGER NOT NULL,
    "status" "HifzParaStatus" NOT NULL,
    "completedAt" TIMESTAMP(3),
    "testScore" INTEGER,
    "testedById" TEXT,
    "testedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HifzParaProgress_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HifzSettings_institutionId_key" ON "HifzSettings"("institutionId");

-- CreateIndex
CREATE INDEX "HifzHalaqa_institutionId_idx" ON "HifzHalaqa"("institutionId");

-- CreateIndex
CREATE INDEX "HifzEnrollment_institutionId_studentId_idx" ON "HifzEnrollment"("institutionId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "HifzEnrollment_halaqaId_studentId_key" ON "HifzEnrollment"("halaqaId", "studentId");

-- CreateIndex
CREATE INDEX "HifzEntry_institutionId_date_idx" ON "HifzEntry"("institutionId", "date");

-- CreateIndex
CREATE INDEX "HifzEntry_halaqaId_date_idx" ON "HifzEntry"("halaqaId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "HifzEntry_studentId_date_type_key" ON "HifzEntry"("studentId", "date", "type");

-- CreateIndex
CREATE INDEX "HifzParaProgress_institutionId_idx" ON "HifzParaProgress"("institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "HifzParaProgress_studentId_para_key" ON "HifzParaProgress"("studentId", "para");

-- AddForeignKey
ALTER TABLE "HifzSettings" ADD CONSTRAINT "HifzSettings_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzHalaqa" ADD CONSTRAINT "HifzHalaqa_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzHalaqa" ADD CONSTRAINT "HifzHalaqa_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzHalaqa" ADD CONSTRAINT "HifzHalaqa_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEnrollment" ADD CONSTRAINT "HifzEnrollment_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEnrollment" ADD CONSTRAINT "HifzEnrollment_halaqaId_fkey" FOREIGN KEY ("halaqaId") REFERENCES "HifzHalaqa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEnrollment" ADD CONSTRAINT "HifzEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEntry" ADD CONSTRAINT "HifzEntry_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEntry" ADD CONSTRAINT "HifzEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEntry" ADD CONSTRAINT "HifzEntry_halaqaId_fkey" FOREIGN KEY ("halaqaId") REFERENCES "HifzHalaqa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzEntry" ADD CONSTRAINT "HifzEntry_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzParaProgress" ADD CONSTRAINT "HifzParaProgress_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzParaProgress" ADD CONSTRAINT "HifzParaProgress_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HifzParaProgress" ADD CONSTRAINT "HifzParaProgress_testedById_fkey" FOREIGN KEY ("testedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

