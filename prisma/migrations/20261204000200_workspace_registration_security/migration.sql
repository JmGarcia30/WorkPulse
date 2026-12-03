ALTER TABLE "WorkspaceApplication" ADD COLUMN "updatedAt" TIMESTAMP(3);
UPDATE "WorkspaceApplication" AS application SET "updatedAt" = registration."updatedAt"
FROM "CompanyRegistration" AS registration WHERE registration.id = application."registrationId";
ALTER TABLE "WorkspaceApplication" ALTER COLUMN "updatedAt" SET NOT NULL;

CREATE UNIQUE INDEX "WorkspaceApplication_pending_slug_unique"
ON "WorkspaceApplication" (lower("slug")) WHERE "status" = 'PENDING';

CREATE TABLE "RegistrationSecurityEvent" (
    "id" TEXT PRIMARY KEY,
    "category" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "emailKey" TEXT,
    "sourceKey" TEXT,
    "actorAdministratorId" TEXT,
    "applicationId" TEXT,
    "dedupeKey" TEXT UNIQUE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "RegistrationSecurityEvent_createdAt_idx" ON "RegistrationSecurityEvent"("createdAt");
CREATE INDEX "RegistrationSecurityEvent_emailKey_createdAt_idx" ON "RegistrationSecurityEvent"("emailKey", "createdAt");
CREATE INDEX "RegistrationSecurityEvent_applicationId_createdAt_idx" ON "RegistrationSecurityEvent"("applicationId", "createdAt");

CREATE TABLE "RegistrationIngressBudget" (
    "key" TEXT PRIMARY KEY,
    "attempts" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "RegistrationIngressBudget_windowStart_idx" ON "RegistrationIngressBudget"("windowStart");
