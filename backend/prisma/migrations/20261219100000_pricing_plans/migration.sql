-- CreateEnum
CREATE TYPE "PlanUpgradeStatus" AS ENUM ('OPEN', 'DONE', 'DISMISSED');

-- AlterEnum
ALTER TYPE "PlatformPricingModel" ADD VALUE 'SLAB';

-- CreateTable
CREATE TABLE "PlatformPriceList" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "slabs" JSONB NOT NULL,
    "supportPhone" TEXT,
    "supportWhatsapp" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformPriceList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanUpgradeRequest" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "note" TEXT,
    "status" "PlanUpgradeStatus" NOT NULL DEFAULT 'OPEN',
    "handledById" TEXT,
    "handledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanUpgradeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanUpgradeRequest_institutionId_idx" ON "PlanUpgradeRequest"("institutionId");

-- CreateIndex
CREATE INDEX "PlanUpgradeRequest_status_idx" ON "PlanUpgradeRequest"("status");

-- AddForeignKey
ALTER TABLE "PlanUpgradeRequest" ADD CONSTRAINT "PlanUpgradeRequest_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ── Seed (2026-12-19 owner pricing decision) ────────────────────────────────

-- PeopleNIT price list: ৳30 under 100 students; ৳20 from 100 (min ৳3,000);
-- ৳15 from 300 (min ৳6,000); ৳10 from 500 (min ৳7,500).
INSERT INTO "PlatformPriceList" ("id", "slabs", "createdAt", "updatedAt")
VALUES ('default', '[{"minStudents":0,"rate":30,"minimum":0},{"minStudents":100,"rate":20,"minimum":3000},{"minStudents":300,"rate":15,"minimum":6000},{"minStudents":500,"rate":10,"minimum":7500}]'::jsonb, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Feature flags the free plan switches off. Missing flags resolve to "on", so
-- inserting them as defaultEnabled = true changes nothing for existing schools.
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-fees', 'fees', 'Fees & billing', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-exams', 'exams', 'Exams & results', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-sms', 'sms', 'sms', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-campaigns', 'campaigns', 'campaigns', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-ai', 'ai', 'ai', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-website', 'website', 'School website', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-parent-portal', 'parent_portal', 'Student & parent portal', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-online-payments', 'online_payments', 'online_payments', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-admissions-crm', 'admissions_crm', 'admissions_crm', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-analytics', 'analytics', 'analytics', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-library', 'library', 'library', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-transport', 'transport', 'transport', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-hr', 'hr', 'hr', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-inventory', 'inventory', 'inventory', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-qr-attendance', 'qr_attendance', 'qr_attendance', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-api-access', 'api_access', 'api_access', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-multi-branch', 'multi_branch', 'multi_branch', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-data-tools', 'data_tools', 'data_tools', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-islamic-donations', 'islamic.donations', 'islamic.donations', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-islamic-character', 'islamic.character', 'islamic.character', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-islamic-hifz', 'islamic.hifz', 'islamic.hifz', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-appointments', 'appointments', 'appointments', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-mailbox', 'mailbox', 'mailbox', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-tutor-payouts', 'tutor_payouts', 'tutor_payouts', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;
INSERT INTO "FeatureFlag" ("id", "key", "description", "defaultEnabled", "createdAt", "updatedAt") VALUES ('feature-website-remove-branding', 'website_remove_branding', 'website_remove_branding', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) ON CONFLICT ("key") DO NOTHING;

-- Plans: Free (up to 50 students, records only) and Standard (everything).
INSERT INTO "Plan" ("id", "name", "slug", "studentCap", "description", "isArchived", "displayOrder", "createdAt", "updatedAt")
VALUES ('plan-free', 'Free', 'free', 50, 'Up to 50 students. Student and staff records, classes, attendance and notices.', false, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
       ('plan-standard', 'Standard', 'standard', NULL, 'Everything. Billed per student from the PeopleNIT price list.', false, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- Free plan: every paid feature off.
INSERT INTO "PlanFeature" ("id", "planId", "featureKey", "enabled", "limitValue", "createdAt", "updatedAt")
SELECT 'pf-free-' || replace(replace(f."key", '.', '-'), '_', '-'), p."id", f."key", false, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Plan" p JOIN "FeatureFlag" f ON f."key" IN ('fees', 'exams', 'sms', 'campaigns', 'ai', 'website', 'parent_portal', 'online_payments', 'admissions_crm', 'analytics', 'library', 'transport', 'hr', 'inventory', 'qr_attendance', 'api_access', 'multi_branch', 'data_tools', 'islamic.donations', 'islamic.character', 'islamic.hifz', 'appointments', 'mailbox', 'tutor_payouts', 'website_remove_branding')
WHERE p."slug" = 'free'
ON CONFLICT ("planId", "featureKey") DO NOTHING;
