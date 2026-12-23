-- CreateEnum
CREATE TYPE "SchoolGroupSchoolStatus" AS ENUM ('INVITED', 'ACCEPTED', 'DECLINED', 'LEFT');

-- CreateTable
CREATE TABLE "SchoolGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolGroupInstitution" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "status" "SchoolGroupSchoolStatus" NOT NULL DEFAULT 'INVITED',
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "respondedById" TEXT,

    CONSTRAINT "SchoolGroupInstitution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolGroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchoolGroupInstitution_institutionId_status_idx" ON "SchoolGroupInstitution"("institutionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolGroupInstitution_groupId_institutionId_key" ON "SchoolGroupInstitution"("groupId", "institutionId");

-- CreateIndex
CREATE INDEX "SchoolGroupMember_userId_idx" ON "SchoolGroupMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolGroupMember_groupId_userId_key" ON "SchoolGroupMember"("groupId", "userId");

-- AddForeignKey
ALTER TABLE "SchoolGroupInstitution" ADD CONSTRAINT "SchoolGroupInstitution_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "SchoolGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGroupInstitution" ADD CONSTRAINT "SchoolGroupInstitution_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGroupMember" ADD CONSTRAINT "SchoolGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "SchoolGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolGroupMember" ADD CONSTRAINT "SchoolGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

