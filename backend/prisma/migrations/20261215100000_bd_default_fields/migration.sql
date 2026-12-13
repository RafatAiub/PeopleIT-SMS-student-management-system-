-- AlterTable
ALTER TABLE "Institution" ADD COLUMN     "addressDistrict" TEXT,
ADD COLUMN     "addressDivision" TEXT,
ADD COLUMN     "addressPostCode" TEXT,
ADD COLUMN     "addressUnion" TEXT,
ADD COLUMN     "addressUpazila" TEXT,
ADD COLUMN     "boardCentreCode" TEXT,
ADD COLUMN     "boardInstituteCode" TEXT,
ADD COLUMN     "educationBoard" TEXT,
ADD COLUMN     "institutionType" TEXT;

-- AlterTable
ALTER TABLE "Subject" ADD COLUMN     "code" TEXT,
ADD COLUMN     "nameBn" TEXT;

-- AlterTable
ALTER TABLE "SubjectOffering" ADD COLUMN     "caMax" DECIMAL(5,2),
ADD COLUMN     "cqMax" DECIMAL(5,2),
ADD COLUMN     "cqPass" DECIMAL(5,2),
ADD COLUMN     "mcqMax" DECIMAL(5,2),
ADD COLUMN     "mcqPass" DECIMAL(5,2),
ADD COLUMN     "practicalMax" DECIMAL(5,2),
ADD COLUMN     "practicalPass" DECIMAL(5,2),
ADD COLUMN     "subjectType" TEXT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "birthRegistrationNo" TEXT,
ADD COLUMN     "fatherNameBn" TEXT,
ADD COLUMN     "fatherNameEn" TEXT,
ADD COLUMN     "fatherNid" TEXT,
ADD COLUMN     "motherNameBn" TEXT,
ADD COLUMN     "motherNameEn" TEXT,
ADD COLUMN     "motherNid" TEXT,
ADD COLUMN     "nameBn" TEXT,
ADD COLUMN     "permanentDistrict" TEXT,
ADD COLUMN     "permanentDivision" TEXT,
ADD COLUMN     "permanentPostCode" TEXT,
ADD COLUMN     "permanentPostOffice" TEXT,
ADD COLUMN     "permanentUnion" TEXT,
ADD COLUMN     "permanentUpazila" TEXT,
ADD COLUMN     "permanentVillage" TEXT,
ADD COLUMN     "presentDistrict" TEXT,
ADD COLUMN     "presentDivision" TEXT,
ADD COLUMN     "presentPostCode" TEXT,
ADD COLUMN     "presentPostOffice" TEXT,
ADD COLUMN     "presentUnion" TEXT,
ADD COLUMN     "presentUpazila" TEXT,
ADD COLUMN     "presentVillage" TEXT;

-- AlterTable
ALTER TABLE "Guardian" ADD COLUMN     "nameBn" TEXT;

-- AlterTable
ALTER TABLE "FeeCategory" ADD COLUMN     "feeHeadType" TEXT,
ADD COLUMN     "nameBn" TEXT;

-- AlterTable
ALTER TABLE "ExamResult" ADD COLUMN     "caMarks" DECIMAL(5,2),
ADD COLUMN     "cqMarks" DECIMAL(5,2),
ADD COLUMN     "gradePoint" DECIMAL(3,2),
ADD COLUMN     "isAbsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mcqMarks" DECIMAL(5,2),
ADD COLUMN     "practicalMarks" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "PayrollRecord" ADD COLUMN     "paymentMethod" TEXT,
ADD COLUMN     "paymentRef" TEXT;

-- AlterTable
ALTER TABLE "LeaveType" ADD COLUMN     "annualEntitlementDays" INTEGER,
ADD COLUMN     "carryForward" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "HifzEnrollment" ADD COLUMN     "entryParas" INTEGER,
ADD COLUMN     "nazeraCompleted" BOOLEAN,
ADD COLUMN     "tajweedLevel" TEXT;

-- CreateTable
CREATE TABLE "EmployeeDetail" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nameBn" TEXT,
    "fatherNameEn" TEXT,
    "fatherNameBn" TEXT,
    "motherNameEn" TEXT,
    "motherNameBn" TEXT,
    "nidNumber" TEXT,
    "employmentType" TEXT,
    "firstJoiningDate" DATE,
    "mpoStatus" TEXT,
    "mpoIndexNumber" TEXT,
    "mpoEnlistingDate" DATE,
    "payScaleGrade" TEXT,
    "bankName" TEXT,
    "bankBranchName" TEXT,
    "bankRoutingNumber" TEXT,
    "bankAccountName" TEXT,
    "bankAccountNumber" TEXT,
    "educationHistory" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeDetail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeDetail_userId_key" ON "EmployeeDetail"("userId");

-- CreateIndex
CREATE INDEX "EmployeeDetail_institutionId_idx" ON "EmployeeDetail"("institutionId");

-- CreateIndex
CREATE INDEX "Student_institutionId_birthRegistrationNo_idx" ON "Student"("institutionId", "birthRegistrationNo");

-- AddForeignKey
ALTER TABLE "EmployeeDetail" ADD CONSTRAINT "EmployeeDetail_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeDetail" ADD CONSTRAINT "EmployeeDetail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

