-- CreateTable
CREATE TABLE "ExamRoom" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "building" TEXT,
    "rows" INTEGER NOT NULL,
    "benchesPerRow" INTEGER NOT NULL,
    "seatsPerBench" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamRoom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatPlan" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "mixClasses" BOOLEAN NOT NULL DEFAULT false,
    "generatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeatPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeatAssignment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "seatPlanId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "row" INTEGER NOT NULL,
    "bench" INTEGER NOT NULL,
    "seat" INTEGER NOT NULL,
    "seatNo" INTEGER NOT NULL,

    CONSTRAINT "SeatAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ExamRoom_institutionId_idx" ON "ExamRoom"("institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "ExamRoom_institutionId_name_key" ON "ExamRoom"("institutionId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SeatPlan_examId_key" ON "SeatPlan"("examId");

-- CreateIndex
CREATE INDEX "SeatPlan_institutionId_idx" ON "SeatPlan"("institutionId");

-- CreateIndex
CREATE INDEX "SeatAssignment_institutionId_idx" ON "SeatAssignment"("institutionId");

-- CreateIndex
CREATE INDEX "SeatAssignment_roomId_idx" ON "SeatAssignment"("roomId");

-- CreateIndex
CREATE INDEX "SeatAssignment_studentId_idx" ON "SeatAssignment"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatAssignment_seatPlanId_studentId_key" ON "SeatAssignment"("seatPlanId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "SeatAssignment_seatPlanId_roomId_seatNo_key" ON "SeatAssignment"("seatPlanId", "roomId", "seatNo");

-- AddForeignKey
ALTER TABLE "ExamRoom" ADD CONSTRAINT "ExamRoom_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatPlan" ADD CONSTRAINT "SeatPlan_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatPlan" ADD CONSTRAINT "SeatPlan_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatAssignment" ADD CONSTRAINT "SeatAssignment_seatPlanId_fkey" FOREIGN KEY ("seatPlanId") REFERENCES "SeatPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatAssignment" ADD CONSTRAINT "SeatAssignment_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "ExamRoom"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SeatAssignment" ADD CONSTRAINT "SeatAssignment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

