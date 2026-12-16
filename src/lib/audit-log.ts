export type AuditSource = 'SESSION' | 'IAM' | 'STOCK';

export interface RecordAuditLogInput {
  entityName: string;
  entityId: string;
  action: string;
  actorId: string;
  diff?: Record<string, any>;
}

export interface UnifiedAuditEvent {
  id: string;
  source: AuditSource;
  action: string;
  entity_name: string;
  entity_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_username: string | null;
  actor_role: string | null;
  site_ids: string[];
  sites: Array<{ id: string; code?: string | null; name: string; site_type?: string | null }>;
  ip_address: string | null;
  summary: string;
  details: Record<string, any>;
  created_at: string;
}

/**
 * Safely parse a JSON `diff` / state column from the database.
 */
export function parseAuditJson(raw?: string | null): Record<string, any> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : { raw };
  } catch {
    return { raw };
  }
}

/**
 * Write an entry to the `audit_log` table without failing the caller operation if logging errors.
 */
export async function recordAuditLog(db: any, input: RecordAuditLogInput): Promise<void> {
  try {
    if (!db?.auditLog?.create) return;
    await db.auditLog.create({
      data: {
        entityName: input.entityName,
        entityId: input.entityId,
        action: input.action,
        actorId: input.actorId,
        diff: JSON.stringify(input.diff ?? {}),
      },
    });
  } catch (err) {
    console.error('[audit-log] Failed to record audit log:', err);
  }
}

/**
 * Extract client user-agent string cleanly from request headers.
 */
export function requestUserAgent(headers: Headers): string | null {
  const ua = headers.get('user-agent');
  return ua ? ua.slice(0, 200) : null;
}
