-- AlterTable
ALTER TABLE "SiteCustomer" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "setPasswordSentAt" TIMESTAMP(3),
ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;


-- sec-fixes-2: existing customers who already have a real password keep
-- working — treat them as verified (an admin grant will not reclaim them).
-- Unclaimed admin-granted records (placeholder hash) stay unverified.
UPDATE "SiteCustomer"
SET "emailVerifiedAt" = "createdAt"
WHERE "emailVerifiedAt" IS NULL
  AND "passwordHash" NOT LIKE 'unclaimed:%';
