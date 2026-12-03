CREATE TYPE "WorkspaceApplicationStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "WorkspaceApplication" (
    "registrationId" TEXT PRIMARY KEY REFERENCES "CompanyRegistration"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "slug" TEXT NOT NULL,
    "status" "WorkspaceApplicationStatus" NOT NULL DEFAULT 'DRAFT',
    "configuration" JSONB NOT NULL DEFAULT '{}',
    "logo" BYTEA,
    "logoMimeType" TEXT,
    "sessionHash" TEXT UNIQUE,
    "sessionExpiresAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "rejectionReason" TEXT,
    "planTier" "SubscriptionTier",
    "durationMonths" INTEGER,
    "consentVersion" TEXT,
    "notificationStatus" "OrganizationInvitationDelivery",
    "notificationAttemptAt" TIMESTAMP(3)
);
CREATE INDEX "WorkspaceApplication_status_submittedAt_idx" ON "WorkspaceApplication"("status", "submittedAt");
CREATE INDEX "WorkspaceApplication_slug_status_idx" ON "WorkspaceApplication"("slug", "status");

ALTER TABLE "Organization"
    ADD COLUMN "industry" TEXT,
    ADD COLUMN "workforceSize" TEXT,
    ADD COLUMN "departments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "jobPositions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "employmentTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "defaultPayFrequency" "PayFrequency";
