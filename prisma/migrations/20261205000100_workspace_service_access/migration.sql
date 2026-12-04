ALTER TYPE "CompensationType" ADD VALUE IF NOT EXISTS 'HOURLY';
ALTER TABLE "Employee" ADD COLUMN "registrationFingerprint" TEXT;
ALTER TABLE "Organization" ADD COLUMN "enabledServices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Organization" ADD COLUMN "requestedServices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Organization" ADD COLUMN "payrollCalendar" JSONB;
ALTER TABLE "OrganizationPayrollPolicy" ADD COLUMN "overtimeHourlyRate" DECIMAL(12,4);
