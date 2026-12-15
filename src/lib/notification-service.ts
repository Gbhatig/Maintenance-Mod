import type { PrismaClient } from '@prisma/client';

export type NotificationSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface EmitNotificationInput {
  siteId?: string | null;
  type: string;
  severity?: NotificationSeverity;
  title: string;
  message: string;
  docType?: string | null;
  docId?: string | null;
  targetRole?: string | null;
}

/**
 * Persist an in-app ERP notification log entry. Fails softly if the table is not
 * present in a minimal test mock so callers never abort a stock transaction.
 */
export async function emitNotification(client: any, input: EmitNotificationInput) {
  if (!client?.notificationLog?.create) return null;
  return client.notificationLog.create({
    data: {
      siteId: input.siteId ?? null,
      type: input.type,
      severity: input.severity ?? 'INFO',
      title: input.title,
      message: input.message,
      docType: input.docType ?? null,
      docId: input.docId ?? null,
      targetRole: input.targetRole ?? null,
    },
  });
}

export async function listNotifications(
  client: PrismaClient,
  opts: { siteId?: string | null; targetRole?: string | null; unreadOnly?: boolean; limit?: number } = {}
) {
  const where: any = { isDeleted: false };
  if (opts.siteId && opts.siteId !== 'ALL') {
    where.OR = [{ siteId: opts.siteId }, { siteId: null }];
  }
  if (opts.targetRole) {
    where.targetRole = opts.targetRole;
  }
  if (opts.unreadOnly) {
    where.isRead = false;
  }

  return client.notificationLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: Math.min(200, Math.max(1, opts.limit ?? 50)),
  });
}

export async function markNotificationRead(client: PrismaClient, id: string) {
  return client.notificationLog.update({
    where: { id },
    data: { isRead: true },
  });
}
