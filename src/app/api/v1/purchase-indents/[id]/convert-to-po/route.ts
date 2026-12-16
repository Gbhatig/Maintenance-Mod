import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';
import { getCallerSites, findCallerSite } from '@/lib/caller-sites';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json().catch(() => ({}));
    const {
      vendor_id,
      site_id,
      delivery_date,
      payment_terms = 'Net 30 Days',
    } = body;
    const created_by = actorName(request, body.created_by);
    const updated_by = actorName(request, body.updated_by);

    const hqRows: Array<{ id: string }> = await prisma.$queryRaw`
      SELECT id FROM sites WHERE site_type = 'HQ' AND is_deleted = false LIMIT 1
    `;
    const hqSite = hqRows[0] || null;
    const hqOnly = () =>
      NextResponse.json(
        { error: { code: 'HQ_ONLY', message: 'Only Headquarters (HQ) can create Purchase Orders.' } },
        { status: 403 }
      );
    // With sign-in on, the caller's site comes from the database, never from the body.
    const caller = await getCallerSites(request, prisma);
    if (caller.kind === 'user') {
      if (!findCallerSite(caller.sites, ['HQ'])) return hqOnly();
    } else if (caller.kind === 'unknown') {
      // Sign-in off: no verified identity; check the site the client says it is acting for.
      const callerSiteId = body.caller_site_id || body.active_site_id || site_id;
      if (hqSite && callerSiteId && callerSiteId !== 'ALL' && callerSiteId !== hqSite.id) return hqOnly();
    }

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
      include: { items: true, purchaseOrders: true },
    });

    if (!indent) {
      return NextResponse.json({ error: { message: 'Indent not found' } }, { status: 404 });
    }

    if (indent.status === 'FOR_APPROVAL' || indent.status === 'REJECTED_WITHDRAWN') {
      return NextResponse.json(
        { error: { code: 'INDENT_NOT_APPROVED', message: 'Indent must be approved by Central Warehouse before HQ can create a Purchase Order.' } },
        { status: 400 }
      );
    }

    if (indent.purchaseOrders && indent.purchaseOrders.length > 0) {
      return NextResponse.json(
        { error: { message: `Indent is already linked to PO ${indent.purchaseOrders[0].poNumber}` } },
        { status: 400 }
      );
    }

    // Default vendor if none provided
    let vendorId = vendor_id;
    if (!vendorId) {
      const firstVendor = await prisma.vendor.findFirst();
      if (!firstVendor) {
        return NextResponse.json(
          { error: { message: 'Please create at least one vendor before generating a Purchase Order' } },
          { status: 400 }
        );
      }
      vendorId = firstVendor.id;
    }

    // Validate site_id against database to avoid Foreign Key constraint violation
    let finalSiteId: string | null = null;
    if (site_id && site_id !== 'ALL') {
      const siteExists = await prisma.site.findUnique({ where: { id: site_id } });
      if (siteExists && !siteExists.isDeleted) {
        finalSiteId = siteExists.id;
      }
    }

    // Auto-resolve site_id if not explicitly provided or invalid
    if (!finalSiteId && indent.items.length > 0) {
      const firstItemId = indent.items[0].itemId;
      if (firstItemId) {
        const itemRecord = await prisma.item.findUnique({ where: { id: firstItemId } });
        if (itemRecord?.siteId) {
          finalSiteId = itemRecord.siteId;
        }
      }
    }

    if (!finalSiteId) {
      const defaultSite = await prisma.site.findFirst({ where: { isDeleted: false } });
      if (defaultSite) {
        finalSiteId = defaultSite.id;
      }
    }

    const poCount = await prisma.purchaseOrder.count();
    const poNumber = `PO-${new Date().getFullYear()}-${String(poCount + 1).padStart(4, '0')}`;

    // Compute line items
    let itemValue = 0;
    const poItemInputs = indent.items.map((it) => {
      const qty = it.qtyPrimary || it.qtyAlt || 1;
      const rate = 150; // standard base rate
      const gst = 18;
      const baseTotal = qty * rate;
      const tax = baseTotal * (gst / 100);
      const lineTotal = baseTotal + tax;
      itemValue += baseTotal;

      return {
        itemId: it.itemId,
        itemCode: it.itemCode,
        itemName: it.itemName,
        unit: 'Pcs',
        orderedQuantity: qty,
        unitPrice: rate,
        discountPercent: 0,
        gstRate: gst,
        taxAmount: tax,
        lineTotal,
      };
    });

    const taxValue = itemValue * 0.18;
    const poTotal = itemValue + taxValue;

    const newPo = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        vendor: {
          connect: { id: vendorId },
        },
        site: finalSiteId ? { connect: { id: finalSiteId } } : undefined,
        linkedIndent: { connect: { id: indent.id } },
        linkedIndentNo: indent.indentNumber,
        issueDate: new Date(),
        expectedDeliveryDate: delivery_date ? new Date(delivery_date) : null,
        paymentTerms: payment_terms,
        itemValue: isNaN(itemValue) ? 0 : Math.round(itemValue * 100) / 100,
        taxValue: isNaN(taxValue) ? 0 : Math.round(taxValue * 100) / 100,
        poTotal: isNaN(poTotal) ? 0 : Math.round(poTotal * 100) / 100,
        netValue: isNaN(poTotal) ? 0 : Math.round(poTotal * 100) / 100,
        status: 'ISSUED',
        createdBy: created_by,
        updatedBy: updated_by,
        items: {
          create: poItemInputs,
        },
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    // Update indent status to ISSUED
    await prisma.purchaseIndent.update({
      where: { id: indent.id },
      data: { status: 'ISSUED' },
    });

    return NextResponse.json({
      success: true,
      data: newPo,
      message: `Purchase Order ${newPo.poNumber} created from Indent ${indent.indentNumber}`,
    });
  } catch (error: any) {
    console.error('Error converting indent to PO:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';
