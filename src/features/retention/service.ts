import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/prisma';
import type { UserSessionPayload } from '@/lib/auth/session';
import { canManageRetention, policyInputSchema } from './domain';
import { z } from 'zod';

export async function authorizeRetention(actor: UserSessionPayload) {
  if (!canManageRetention(actor.role)) throw new Error('FORBIDDEN');
  const user = await prisma.user.findFirst({ where: { id: actor.userId, organizationId: actor.organizationId, role: { in: ['HR_ADMIN', 'ORGANIZATION_ADMIN'] } }, select: { id: true } });
  if (!user) throw new Error('FORBIDDEN');
}
// Shared organization lock serializes policy publication, acknowledgments and reviews.
export async function lockRetention(tx: Prisma.TransactionClient, organizationId: string) {
  await tx.$queryRaw`SELECT id FROM "Organization" WHERE id = ${organizationId} FOR UPDATE`;
}
export async function savePolicy(actor: UserSessionPayload, raw: unknown) {
  await authorizeRetention(actor);
  const input = policyInputSchema.parse(raw);
  return prisma.$transaction(async tx => {
    await lockRetention(tx, actor.organizationId);
    const user = await tx.user.findFirst({ where: { id: actor.userId, organizationId: actor.organizationId, role: { in: ['HR_ADMIN', 'ORGANIZATION_ADMIN'] } }, select: { id: true } });
    if (!user) throw new Error('FORBIDDEN');
    const current = await tx.retentionPolicy.findUnique({ where: { organizationId: actor.organizationId } });
    if ((current?.version ?? 0) !== input.expectedVersion) throw new Error('STALE_POLICY');
    if (current?.noticeVersion === input.noticeVersion && current.noticeBody !== input.noticeBody) throw new Error('NEW_NOTICE_VERSION_REQUIRED');
    if (current?.noticeVersion !== input.noticeVersion) {
      const reused = await tx.retentionEvent.findFirst({ where: { organizationId: actor.organizationId, action: 'POLICY_APPROVED', snapshot: { path: ['after', 'noticeVersion'], equals: input.noticeVersion } } });
      if (reused) throw new Error('NOTICE_VERSION_ALREADY_USED');
    }
    const data = { version: (current?.version ?? 0) + 1, noticeVersion: input.noticeVersion, noticeBody: input.noticeBody, periods: input.periods, approvalReference: input.approvalReference, approvedAt: new Date() };
    const policy = await tx.retentionPolicy.upsert({ where: { organizationId: actor.organizationId }, create: { organizationId: actor.organizationId, ...data }, update: data });
    await tx.retentionEvent.create({ data: { organizationId: actor.organizationId, actorUserId: actor.userId, action: 'POLICY_APPROVED', targetType: 'POLICY', targetId: actor.organizationId, policyVersion: policy.version, reason: input.approvalReference, snapshot: { before: current ? JSON.parse(JSON.stringify(current)) : null, after: JSON.parse(JSON.stringify(policy)) } } });
    return policy;
  });
}
export const reviewInputSchema = z.object({
  targetType: z.enum(['APPLICATION', 'EMPLOYEE']), targetId: z.string().min(1).max(200),
  action: z.enum(['REVIEW_RECORDED', 'PROTECTION_UPDATED']),
  reason: z.string().trim().min(10).max(2000),
  legalHold: z.boolean(), mandatoryPreservation: z.boolean(), expectedEventId: z.string().max(200),
});
export async function recordReview(actor: UserSessionPayload, raw: unknown) {
  await authorizeRetention(actor);
  const input = reviewInputSchema.parse(raw);
  return prisma.$transaction(async tx => {
    await lockRetention(tx, actor.organizationId);
    const user = await tx.user.findFirst({ where: { id: actor.userId, organizationId: actor.organizationId, role: { in: ['HR_ADMIN', 'ORGANIZATION_ADMIN'] } }, select: { id: true } });
    if (!user) throw new Error('FORBIDDEN');
    const target = input.targetType === 'APPLICATION'
      ? await tx.application.findFirst({ where: { id: input.targetId, job: { organizationId: actor.organizationId } }, select: { id: true } })
      : await tx.employee.findFirst({ where: { id: input.targetId, organizationId: actor.organizationId }, select: { id: true } });
    if (!target) throw new Error('RECORD_NOT_FOUND');
    const where = { organizationId: actor.organizationId, targetType: input.targetType, targetId: input.targetId };
    const previous = await tx.retentionEvent.findFirst({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    if ((previous?.id ?? '') !== input.expectedEventId) throw new Error('STALE_REVIEW');
    const policy = await tx.retentionPolicy.findUnique({ where: { organizationId: actor.organizationId } });
    await tx.retentionEvent.create({ data: { ...where, actorUserId: actor.userId, action: input.action, reason: input.reason, policyVersion: policy?.version, snapshot: input.action === 'PROTECTION_UPDATED' ? { legalHold: input.legalHold, mandatoryPreservation: input.mandatoryPreservation } : { outcome: 'RETAIN_PENDING_APPROVED_DISPOSAL_WORKFLOW' } } });
  });
}
