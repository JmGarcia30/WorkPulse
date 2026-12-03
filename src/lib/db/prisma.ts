import { PrismaClient } from '@prisma/client';
import { databaseTarget } from './environment-safety';

// Also validate before build-time database access, which precedes server startup.
databaseTarget();

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Development reloads can retain an instance created before these models existed.
const cachedPrisma = globalForPrisma.prisma;
export const prisma =
  cachedPrisma?.retentionPolicy &&
  cachedPrisma?.retentionEvent &&
  cachedPrisma?.staffSession &&
  cachedPrisma?.organizationEmailIntegration &&
  cachedPrisma?.organizationEmailOAuthAttempt &&
  cachedPrisma?.hrEmailDelivery
    && cachedPrisma?.employeeFinalPay
    && cachedPrisma?.employeeFinalPayPayment
    && cachedPrisma?.employeeFinalPayAudit
    && cachedPrisma?.payrollNotification
    && cachedPrisma?.payrollInputRevision
    && cachedPrisma?.subscriptionRequest
    && cachedPrisma?.registrationSecurityEvent
    && cachedPrisma?.registrationIngressBudget
    ? cachedPrisma
    : new PrismaClient({
        transactionOptions: { maxWait: 10_000, timeout: 30_000 },
        log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
      });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
