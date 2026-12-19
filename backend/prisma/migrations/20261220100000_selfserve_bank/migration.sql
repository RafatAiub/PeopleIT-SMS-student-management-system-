-- AlterEnum
ALTER TYPE "ManualPayProvider" ADD VALUE 'BANK';

-- AlterTable
ALTER TABLE "PlatformManualPaySettings" ADD COLUMN     "bankAccountName" TEXT,
ADD COLUMN     "bankAccountNumber" TEXT,
ADD COLUMN     "bankBranch" TEXT,
ADD COLUMN     "bankName" TEXT;

