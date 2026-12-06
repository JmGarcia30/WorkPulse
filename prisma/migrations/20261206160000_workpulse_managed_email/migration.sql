-- AlterTable
ALTER TABLE "OrganizationEmailIntegration"
ADD COLUMN "senderDisplayName" TEXT,
ADD COLUMN "replyToEmail" TEXT,
ADD COLUMN "replyToVerifiedAt" TIMESTAMP(3),
ADD COLUMN "pendingReplyToEmail" TEXT,
ADD COLUMN "pendingReplyToCodeHash" TEXT,
ADD COLUMN "pendingReplyToExpiresAt" TIMESTAMP(3),
ADD COLUMN "pendingReplyToAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "hourlySendCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "hourlySendResetAt" TIMESTAMP(3),
ADD COLUMN "dailySendCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "dailySendResetAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "OrganizationEmailAudit" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT,
    "actorId" TEXT,
    "category" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "recipientHash" TEXT NOT NULL,
    "recipientDomain" TEXT NOT NULL,
    "dedupeKey" TEXT,
    "status" TEXT NOT NULL,
    "errorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrganizationEmailAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OrganizationEmailAudit_organizationId_createdAt_idx" ON "OrganizationEmailAudit"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "OrganizationEmailAudit_organizationId_dedupeKey_createdAt_idx" ON "OrganizationEmailAudit"("organizationId", "dedupeKey", "createdAt");

-- CreateIndex
CREATE INDEX "OrganizationEmailAudit_category_createdAt_idx" ON "OrganizationEmailAudit"("category", "createdAt");

-- AddForeignKey
ALTER TABLE "OrganizationEmailAudit" ADD CONSTRAINT "OrganizationEmailAudit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
