-- AlterTable
ALTER TABLE "Institution" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Branch" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Class" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Section" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Subject" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Guardian" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "FeeCategory" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "LibraryBook" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "TransportVehicle" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "TransportRoute" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "StaffProfile" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "PayrollRecord" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "LeaveRequest" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Concession" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Asset" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "AdmissionEnquiry" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "CustomFieldDefinition" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "branchIds" JSONB,
ADD COLUMN     "config" JSONB,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "defaultValue" JSONB,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "editRoles" JSONB,
ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "helpText" TEXT,
ADD COLUMN     "isSystem" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "isUnique" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "labelBn" TEXT,
ADD COLUMN     "placeholder" TEXT,
ADD COLUMN     "showInTable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showOnCreate" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "showOnEdit" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "updatedById" TEXT,
ADD COLUMN     "validation" JSONB,
ADD COLUMN     "viewRoles" JSONB,
ADD COLUMN     "visibility" TEXT NOT NULL DEFAULT 'ALL_STAFF';

-- AlterTable
ALTER TABLE "SupportTicket" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "SiteCourse" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "Family" ADD COLUMN     "customFields" JSONB;

-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN     "customFields" JSONB;

-- CreateTable
CREATE TABLE "PropertyGroup" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameBn" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PropertyGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecordActivity" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "field" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB,
    "summary" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecordActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PropertyGroup_institutionId_entity_idx" ON "PropertyGroup"("institutionId", "entity");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyGroup_institutionId_entity_name_key" ON "PropertyGroup"("institutionId", "entity", "name");

-- CreateIndex
CREATE INDEX "RecordActivity_institutionId_entityType_entityId_createdAt_idx" ON "RecordActivity"("institutionId", "entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "CustomFieldDefinition_institutionId_entity_groupId_idx" ON "CustomFieldDefinition"("institutionId", "entity", "groupId");

-- AddForeignKey
ALTER TABLE "CustomFieldDefinition" ADD CONSTRAINT "CustomFieldDefinition_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "PropertyGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

