import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { computeReorderSuggestions, createReorderIndents } from '@/lib/reorder-service';
import { hasValidCronSecret } from '@/lib/request-user';
import { errorResponse } from '@/lib/route-helpers';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/stock/reorder?site_id=
 * Preview: items at or below their reorder level and how much to order. Creates nothing.
 */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const siteId = new URL(request.url).searchParams.get('site_id');
    const suggestions = await computeReorderSuggestions(prisma, {
      siteId: siteId && siteId !== 'ALL' ? siteId : null,
    });

    return NextResponse.json({
      data: suggestions.map((s) => ({
        site_id: s.siteId,
        site_name: s.siteName,
        item_id: s.itemId,
        item_code: s.itemCode,
        item_name: s.itemName,
        unit: s.unit,
        available_stock: s.availableStock,
        reorder_level: s.reorderLevel,
        max_level: s.maxLevel,
        shortage: s.shortage,
        open_indent_qty: s.openIndentQty,
        suggested_qty: s.suggestedQty,
        warehouses: s.warehouses,
      })),
      count: suggestions.length,
    });
  } catch (error: any) {
    return errorResponse(error, 'GET /api/v1/stock/reorder');
  }
}

/**
 * POST /api/v1/stock/reorder  Body: { site_id? }
 * Creates one draft purchase indent (status FOR_APPROVAL) per site for everything
 * the preview lists. Running it again does not duplicate: quantities already on open
 * indents are subtracted. Meant for a scheduled job: send header x-cron-secret
 * equal to REORDER_CRON_SECRET, or call it signed in with write access to live inventory.
 */
export async function POST(request: NextRequest) {
  const denied = hasValidCronSecret(request) ? null : await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json().catch(() => ({}));
    const siteId = body.site_id && body.site_id !== 'ALL' ? body.site_id : null;
    const leadDays = Number(process.env.REORDER_LEAD_DAYS) > 0 ? Number(process.env.REORDER_LEAD_DAYS) : 7;

    const indents = await prisma.$transaction(
      async (tx) => {
        const suggestions = await computeReorderSuggestions(tx, { siteId });
        return createReorderIndents(tx, suggestions, { leadDays });
      },
      { timeout: 30000, maxWait: 10000 }
    );

    return NextResponse.json(
      {
        success: true,
        count: indents.length,
        data: indents.map((i) => ({
          id: i.id,
          indent_number: i.indentNumber,
          site_id: i.siteId,
          status: i.status,
          lines: i.items.map((l) => ({
            item_id: l.itemId,
            item_code: l.itemCode,
            qty: l.qtyPrimary,
          })),
        })),
        message:
          indents.length === 0
            ? 'Nothing to reorder'
            : `Created ${indents.length} draft purchase indent(s) for approval`,
      },
      { status: indents.length === 0 ? 200 : 201 }
    );
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/stock/reorder');
  }
}
