export interface ParsedIqcRejection {
  reason_id?: string | null;
  reason_label: string;
  qty: number;
  unit?: string | null;
}

export interface RejectionDetail {
  reason: string;
  qty?: number;
  unit?: string;
  grn_no?: string | null;
  remarks?: string | null;
  inspected_by?: string | null;
  date?: string;
}

/**
 * Safely parses `iqc_inspections.rejections_json` into normalized rejection lines.
 */
export function parseIqcRejectionsJson(raw: unknown): ParsedIqcRejection[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry: any) => ({
        reason_id: entry?.reason_id ? String(entry.reason_id) : null,
        reason_label: String(entry?.reason_label || entry?.reason || '').trim(),
        qty: Number(entry?.qty || 0),
        unit: entry?.unit ? String(entry.unit) : null,
      }))
      .filter((entry) => entry.reason_label.length > 0);
  } catch {
    return [];
  }
}

/**
 * Formats a concise human-readable rejection summary from IQC JSON lines and remarks.
 */
export function formatIqcRejectionSummary(
  rawJson: unknown,
  remarks?: string | null,
  grnNo?: string | null
): string | null {
  const lines = parseIqcRejectionsJson(rawJson);
  const parts = lines.map((l) =>
    l.qty > 0 ? `${l.reason_label} (${l.qty}${l.unit ? ` ${l.unit}` : ''})` : l.reason_label
  );
  const trimmedRemarks = typeof remarks === 'string' ? remarks.trim() : '';
  if (trimmedRemarks) {
    parts.push(parts.length > 0 ? `Note: ${trimmedRemarks}` : trimmedRemarks);
  }
  if (parts.length === 0) return null;
  const base = parts.join(', ');
  return grnNo ? `${base} [${grnNo}]` : base;
}

/**
 * Converts a single IQC inspection row into structured RejectionDetail items.
 */
export function iqcRowToRejectionDetails(row: {
  rejections_json?: unknown;
  remarks?: string | null;
  rejected_qty?: number | bigint | null;
  grn_no?: string | null;
  inspected_by?: string | null;
  created_at?: Date | string | null;
}): RejectionDetail[] {
  const lines = parseIqcRejectionsJson(row.rejections_json);
  const remarks = typeof row.remarks === 'string' && row.remarks.trim() ? row.remarks.trim() : null;
  const grnNo = row.grn_no || null;
  const inspectedBy = row.inspected_by || null;
  const date = row.created_at ? new Date(row.created_at).toISOString() : undefined;

  if (lines.length > 0) {
    return lines.map((l, idx) => ({
      reason: l.reason_label,
      qty: l.qty > 0 ? l.qty : undefined,
      unit: l.unit || undefined,
      grn_no: grnNo,
      remarks: idx === 0 ? remarks : null,
      inspected_by: inspectedBy,
      date,
    }));
  }

  if (remarks) {
    const qtyNum = Number(row.rejected_qty ?? 0);
    return [
      {
        reason: remarks,
        qty: qtyNum > 0 ? qtyNum : undefined,
        grn_no: grnNo,
        remarks: null,
        inspected_by: inspectedBy,
        date,
      },
    ];
  }

  return [];
}
