-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "privacyAcknowledgedAt" TIMESTAMP(3),
ADD COLUMN     "privacyNoticeSnapshot" TEXT,
ADD COLUMN     "privacyNoticeVersion" TEXT;

-- CreateTable
CREATE TABLE "RetentionPolicy" (
    "organizationId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "noticeVersion" TEXT NOT NULL,
    "noticeBody" TEXT NOT NULL,
    "periods" JSONB NOT NULL,
    "approvalReference" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RetentionPolicy_pkey" PRIMARY KEY ("organizationId")
);

-- CreateTable
CREATE TABLE "RetentionEvent" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "policyVersion" INTEGER,
    "reason" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RetentionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RetentionEvent_organizationId_createdAt_id_idx" ON "RetentionEvent"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "RetentionEvent_organizationId_targetType_targetId_createdAt_idx" ON "RetentionEvent"("organizationId", "targetType", "targetId", "createdAt");

-- AddForeignKey
ALTER TABLE "RetentionPolicy" ADD CONSTRAINT "RetentionPolicy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionEvent" ADD CONSTRAINT "RetentionEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RetentionEvent" ADD CONSTRAINT "RetentionEvent_actorUserId_organizationId_fkey" FOREIGN KEY ("actorUserId", "organizationId") REFERENCES "User"("id", "organizationId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Legacy applications keep NULL evidence; never fabricate acknowledgment.
ALTER TABLE "Application" ADD CONSTRAINT "Application_privacy_evidence_complete" CHECK (
  ("privacyNoticeVersion" IS NULL AND "privacyAcknowledgedAt" IS NULL AND "privacyNoticeSnapshot" IS NULL)
  OR ("privacyNoticeVersion" IS NOT NULL AND "privacyAcknowledgedAt" IS NOT NULL AND "privacyNoticeSnapshot" IS NOT NULL)
);

-- Retention audit history is append-only, including for accidental direct writes.
CREATE FUNCTION "reject_retention_event_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Retention audit history is append-only';
END;
$$;
CREATE TRIGGER "RetentionEvent_append_only" BEFORE UPDATE OR DELETE ON "RetentionEvent"
FOR EACH ROW EXECUTE FUNCTION "reject_retention_event_mutation"();
