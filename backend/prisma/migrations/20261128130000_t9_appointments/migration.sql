-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'ATTENDED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "AppointmentMode" AS ENUM ('IN_PERSON', 'ONLINE');

-- CreateTable
CREATE TABLE "AppointmentSettings" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "autoConfirm" BOOLEAN NOT NULL DEFAULT true,
    "cancelCutoffHours" INTEGER NOT NULL DEFAULT 12,
    "bookingWindowDays" INTEGER NOT NULL DEFAULT 30,
    "allowGuardians" BOOLEAN NOT NULL DEFAULT true,
    "allowStudents" BOOLEAN NOT NULL DEFAULT false,
    "blockHolidays" BOOLEAN NOT NULL DEFAULT true,
    "remindersEnabled" BOOLEAN NOT NULL DEFAULT true,
    "notifyInApp" BOOLEAN NOT NULL DEFAULT true,
    "notifyEmail" BOOLEAN NOT NULL DEFAULT true,
    "notifySms" BOOLEAN NOT NULL DEFAULT false,
    "updatedByUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentAvailability" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "slotMinutes" INTEGER NOT NULL DEFAULT 15,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "mode" "AppointmentMode" NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "meetingUrl" TEXT,
    "validFrom" DATE,
    "validTo" DATE,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentException" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "reason" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentPtmEvent" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "slotMinutes" INTEGER NOT NULL DEFAULT 10,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "mode" "AppointmentMode" NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "meetingUrl" TEXT,
    "teacherIds" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentPtmEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "guardianId" TEXT,
    "bookedByUserId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "dateKey" TEXT NOT NULL,
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PENDING',
    "availabilityId" TEXT,
    "ptmEventId" TEXT,
    "mode" "AppointmentMode" NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "meetingUrl" TEXT,
    "reason" TEXT,
    "note" TEXT,
    "staffNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decidedByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "cancelReason" TEXT,
    "outcomeAt" TIMESTAMP(3),
    "outcomeByUserId" TEXT,
    "rescheduledFromId" TEXT,
    "reminder24SentAt" TIMESTAMP(3),
    "reminder1SentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentSettings_institutionId_key" ON "AppointmentSettings"("institutionId");

-- CreateIndex
CREATE INDEX "AppointmentAvailability_institutionId_teacherId_idx" ON "AppointmentAvailability"("institutionId", "teacherId");

-- CreateIndex
CREATE INDEX "AppointmentException_institutionId_date_idx" ON "AppointmentException"("institutionId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentException_teacherId_date_key" ON "AppointmentException"("teacherId", "date");

-- CreateIndex
CREATE INDEX "AppointmentPtmEvent_institutionId_date_idx" ON "AppointmentPtmEvent"("institutionId", "date");

-- CreateIndex
CREATE INDEX "Appointment_institutionId_teacherId_startAt_idx" ON "Appointment"("institutionId", "teacherId", "startAt");

-- CreateIndex
CREATE INDEX "Appointment_institutionId_studentId_startAt_idx" ON "Appointment"("institutionId", "studentId", "startAt");

-- CreateIndex
CREATE INDEX "Appointment_institutionId_status_startAt_idx" ON "Appointment"("institutionId", "status", "startAt");

-- CreateIndex
CREATE INDEX "Appointment_teacherId_dateKey_idx" ON "Appointment"("teacherId", "dateKey");

-- AddForeignKey
ALTER TABLE "AppointmentSettings" ADD CONSTRAINT "AppointmentSettings_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentAvailability" ADD CONSTRAINT "AppointmentAvailability_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentAvailability" ADD CONSTRAINT "AppointmentAvailability_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentException" ADD CONSTRAINT "AppointmentException_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentException" ADD CONSTRAINT "AppointmentException_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentPtmEvent" ADD CONSTRAINT "AppointmentPtmEvent_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

