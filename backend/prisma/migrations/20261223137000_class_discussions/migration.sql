-- CreateTable
CREATE TABLE "ClassPost" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "sectionId" TEXT,
    "authorUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "attachmentFileIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "commentsOff" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassPostComment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "hiddenById" TEXT,
    "reportedAt" TIMESTAMP(3),
    "reportedByUserId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassPostComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ClassPost_institutionId_classId_createdAt_idx" ON "ClassPost"("institutionId", "classId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassPost_institutionId_authorUserId_createdAt_idx" ON "ClassPost"("institutionId", "authorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassPostComment_institutionId_postId_createdAt_idx" ON "ClassPostComment"("institutionId", "postId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassPostComment_institutionId_authorUserId_createdAt_idx" ON "ClassPostComment"("institutionId", "authorUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "ClassPostComment" ADD CONSTRAINT "ClassPostComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ClassPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

