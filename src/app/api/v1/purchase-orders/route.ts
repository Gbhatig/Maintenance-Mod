import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = parseInt(searchParams.get('page_size') || '50', 10);
    const status = searchParams.get('status');
    const siteId = searchParams.get('site_id');
    const vendorId = searchParams.get('vendor_id');
    const view = searchParams.get('view') || 'header'; // 'header' | 'item'

    const sortBy = searchParams.get('sort_by') || 'createdAt';
    const sortDir = searchParams.get('sort_dir') === 'asc' ? 'asc' : 'desc';

    const q = searchParams.get('q');
    const qPoNumber = searchParams.get('q_po_number');
    const qVendor = searchParams.get('q_vendor');
    const qApprovedBy = searchParams.get('q_approved_by');
    const qClosedBy = searchParams.get('q_closed_by');
    const qClosedReason = searchParams.get('q_closed_reason');
    const qStatus = searchParams.get('q_status');

    // Build robust where clause using AND array to avoid OR collisions
    const andClauses: any[] = [{ isDeleted: false }];

    if (status && status !== 'ALL') {
      andClauses.push({ status });
    }

    // Check if the requested siteId is HQ, Central, or Global Site
    let isGlobalSite = false;
    if (siteId && siteId !== 'ALL') {
      const siteRows: Array<{ id: string; is_global: boolean | number; site_type: string }> =
        await prisma.$queryRaw`
          SELECT id, is_global, site_type FROM sites WHERE id = ${siteId} LIMIT 1
        `;
      const siteRec = siteRows[0];
      isGlobalSite = Boolean(
        siteRec && (siteRec.is_global || siteRec.site_type === 'HQ' || siteRec.site_type === 'CENTRAL')
      );

      // If it is NOT HQ/Central/Global site, filter strictly by this sub site.
      // Otherwise show all purchase orders across all plants for central control.
      if (!isGlobalSite) {
        andClauses.push({ siteId });
      }
    }

    if (vendorId) {
      andClauses.push({ vendorId });
    }

    if (q && q.trim()) {
      const term = q.trim();
      andClauses.push({
        OR: [
          { poNumber: { contains: term } },
          { vendor: { name: { contains: term } } },
          { vendor: { code: { contains: term } } },
          { site: { is: { name: { contains: term } } } },
          { site: { is: { code: { contains: term } } } },
          { linkedIndentNo: { contains: term } },
          { approvedBy: { contains: term } },
          { notes: { contains: term } },
          {
            items: {
              some: {
                OR: [{ itemCode: { contains: term } }, { itemName: { contains: term } }],
              },
            },
          },
        ],
      });
    }

    if (qPoNumber) andClauses.push({ poNumber: { contains: qPoNumber } });
    if (qVendor) andClauses.push({ vendor: { name: { contains: qVendor } } });
    if (qApprovedBy) andClauses.push({ approvedBy: { contains: qApprovedBy } });
    if (qClosedBy) andClauses.push({ closedBy: { contains: qClosedBy } });
    if (qClosedReason) andClauses.push({ closedReason: { contains: qClosedReason } });
    if (qStatus) andClauses.push({ status: { contains: qStatus } });

    const where: any = { AND: andClauses };

    // Dynamic counts for status pills (respecting site filter)
    const baseCountWhere: any = {
      isDeleted: false,
      ...(siteId && siteId !== 'ALL' && !isGlobalSite ? { siteId } : {}),
    };

    const [allCount, issuedCount, partialCount, receivedCount, cancelledCount] = await Promise.all([
      prisma.purchaseOrder.count({ where: baseCountWhere }),
      prisma.purchaseOrder.count({ where: { ...baseCountWhere, status: 'ISSUED' } }),
      prisma.purchaseOrder.count({ where: { ...baseCountWhere, status: 'PARTIALLY_RECEIVED' } }),
      prisma.purchaseOrder.count({ where: { ...baseCountWhere, status: 'RECEIVED' } }),
      prisma.purchaseOrder.count({ where: { ...baseCountWhere, status: 'CANCELLED' } }),
    ]);

    const statusCounts = {
      all: allCount,
      issued: issuedCount,
      partially_received: partialCount,
      received: receivedCount,
      cancelled: cancelledCount,
    };

    // Sorting mapping
    let orderBy: any = { createdAt: sortDir };
    if (sortBy === 'po_number' || sortBy === 'poNumber') orderBy = { poNumber: sortDir };
    else if (sortBy === 'vendor') orderBy = { vendor: { name: sortDir } };
    else if (sortBy === 'issue_date' || sortBy === 'issueDate') orderBy = { issueDate: sortDir };
    else if (sortBy === 'expected_delivery_date' || sortBy === 'expectedDeliveryDate') orderBy = { expectedDeliveryDate: sortDir };
    else if (sortBy === 'po_total' || sortBy === 'poTotal') orderBy = { poTotal: sortDir };
    else if (sortBy === 'item_value' || sortBy === 'itemValue') orderBy = { itemValue: sortDir };
    else if (sortBy === 'discount') orderBy = { discount: sortDir };
    else if (sortBy === 'net_value' || sortBy === 'netValue') orderBy = { netValue: sortDir };
    else if (sortBy === 'created_at' || sortBy === 'createdAt') orderBy = { createdAt: sortDir };
    else if (sortBy === 'updated_at' || sortBy === 'updatedAt') orderBy = { updatedAt: sortDir };
    else if (sortBy === 'approved_by' || sortBy === 'approvedBy') orderBy = { approvedBy: sortDir };
    else if (sortBy === 'closed_by' || sortBy === 'closedBy') orderBy = { closedBy: sortDir };
    else if (sortBy === 'status') orderBy = { status: sortDir };

    const total = await prisma.purchaseOrder.count({ where });

    const orders = await prisma.purchaseOrder.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy,
      include: {
        vendor: true,
        site: true,
        linkedIndent: true,
        items: {
          include: { item: true },
        },
        receiptSchedules: true,
      },
    });

    // If Item View is requested, flatten the items
    if (view === 'item') {
      const term = q?.trim().toLowerCase() || '';
      const flattenedItems: any[] = [];
      orders.forEach((po) => {
        const poMatches =
          !term ||
          [
            po.poNumber,
            po.vendor?.name,
            po.vendor?.code,
            po.site?.name,
            po.site?.code,
            po.linkedIndentNo,
            po.approvedBy,
            po.notes,
          ].some((v) => v && String(v).toLowerCase().includes(term));

        po.items.forEach((itemLine) => {
          const lineMatches =
            poMatches ||
            [itemLine.itemCode, itemLine.itemName].some(
              (v) => v && String(v).toLowerCase().includes(term)
            );
          if (!lineMatches) return;

          flattenedItems.push({
            id: itemLine.id,
            po_id: po.id,
            po_number: po.poNumber,
            vendor_name: po.vendor?.name || 'Unknown',
            currency: po.currency,
            item_id: itemLine.itemId,
            item_code: itemLine.itemCode,
            item_name: itemLine.itemName,
            unit: itemLine.unit,
            ordered_quantity: itemLine.orderedQuantity,
            received_quantity: itemLine.receivedQuantity,
            unit_price: itemLine.unitPrice,
            discount_percent: itemLine.discountPercent,
            gst_rate: itemLine.gstRate,
            tax_amount: itemLine.taxAmount,
            line_total: itemLine.lineTotal,
            expected_delivery_date: po.expectedDeliveryDate,
            status: po.status,
            created_at: itemLine.createdAt,
          });
        });
      });

      return NextResponse.json({
        data: flattenedItems,
        status_counts: statusCounts,
        meta: {
          page,
          page_size: pageSize,
          total: flattenedItems.length,
          total_pages: 1,
        },
      });
    }

    // Default Header View
    const data = orders.map((po) => ({
      id: po.id,
      po_number: po.poNumber,
      vendor_id: po.vendorId,
      vendor: po.vendor,
      site_id: po.siteId,
      site: po.site,
      currency: po.currency,
      linked_indent_id: po.linkedIndentId,
      linked_indent_no: po.linkedIndentNo,
      issue_date: po.issueDate,
      expected_delivery_date: po.expectedDeliveryDate,
      item_value: po.itemValue,
      discount: po.discount,
      tax_value: po.taxValue,
      po_total: po.poTotal,
      net_value: po.netValue,
      payment_terms: po.paymentTerms,
      delivery_terms: po.deliveryTerms,
      status: po.status,
      approved_by: po.approvedBy,
      approved_at: po.approvedAt,
      closed_by: po.closedBy,
      closed_at: po.closedAt,
      closed_reason: po.closedReason,
      notes: po.notes,
      created_by: po.createdBy,
      updated_by: po.updatedBy,
      created_at: po.createdAt,
      updated_at: po.updatedAt,
      items: po.items,
      items_count: po.items.length,
      receipt_schedules: po.receiptSchedules,
    }));

    return NextResponse.json({
      data,
      status_counts: statusCounts,
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize) || 1,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;

    const body = await request.json();
    const {
      po_number,
      vendor_id,
      site_id,
      currency = 'INR',
      linked_indent_id,
      linked_indent_no,
      issue_date,
      expected_delivery_date,
      discount = 0,
      payment_terms,
      delivery_terms,
      notes,
      items = [],
      receipt_schedules = [],
      status = 'DRAFT',
    } = body;
    const created_by = actorName(request, body.created_by);
    const updated_by = actorName(request, body.updated_by);

    if (!site_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Site selection is required' } },
        { status: 400 }
      );
    }

    const hqRows: Array<{ id: string }> = await prisma.$queryRaw`
      SELECT id FROM sites WHERE site_type = 'HQ' AND is_deleted = false LIMIT 1
    `;
    const hqSite = hqRows[0] || null;
    const callerSiteId = body.caller_site_id || body.active_site_id;
    if (hqSite && callerSiteId && callerSiteId !== 'ALL' && callerSiteId !== hqSite.id) {
      return NextResponse.json(
        { error: { code: 'HQ_ONLY', message: 'Only Headquarters (HQ) can create Purchase Orders.' } },
        { status: 403 }
      );
    }

    if (!vendor_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Vendor selection is required' } },
        { status: 400 }
      );
    }

    if (!issue_date) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Issue date is required' } },
        { status: 400 }
      );
    }

    if (!expected_delivery_date) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Expected delivery date is required' } },
        { status: 400 }
      );
    }

    if (new Date(expected_delivery_date) < new Date(issue_date)) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Expected delivery date cannot be earlier than issue date' } },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'At least one line item is required' } },
        { status: 400 }
      );
    }

    for (let i = 0; i < items.length; i++) {
      const line = items[i];
      if (!line.item_id && !line.item_name) {
        return NextResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: `Item selection is required on line ${i + 1}` } },
          { status: 400 }
        );
      }
      const q = parseFloat(line.quantity || line.ordered_quantity);
      if (isNaN(q) || q <= 0) {
        return NextResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: `Valid ordered quantity greater than 0 is required for ${line.item_name || `line ${i + 1}`}` } },
          { status: 400 }
        );
      }
      const p = parseFloat(line.unit_price || line.rate);
      if (isNaN(p) || p <= 0) {
        return NextResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: `Valid unit rate greater than 0 is required for ${line.item_name || `line ${i + 1}`}` } },
          { status: 400 }
        );
      }
    }

    const count = await prisma.purchaseOrder.count();
    const year = new Date().getFullYear();
    const generatedPoNo =
      po_number && po_number.trim()
        ? po_number.trim().toUpperCase()
        : `PO-${year}-${String(count + 1).padStart(4, '0')}`;

    // Duplicate check
    const existing = await prisma.purchaseOrder.findFirst({
      where: { poNumber: generatedPoNo, isDeleted: false },
    });
    if (existing) {
      return NextResponse.json(
        { error: { code: 'DUPLICATE', message: `PO Number "${generatedPoNo}" already exists` } },
        { status: 409 }
      );
    }

    // Calculate line items and totals
    let computedItemValue = 0;
    let computedTaxValue = 0;

    const formattedItems = items.map((line: any) => {
      const qty = parseFloat(line.quantity || line.ordered_quantity || 0) || 0;
      const price = parseFloat(line.unit_price || line.rate || 0) || 0;
      const discPct = isNaN(parseFloat(line.discount_percent)) ? 0 : parseFloat(line.discount_percent);
      const gst = isNaN(parseFloat(line.gst_rate)) ? 18 : parseFloat(line.gst_rate);

      const baseAmount = qty * price;
      const lineDisc = baseAmount * (discPct / 100);
      const taxableAmount = Math.max(0, baseAmount - lineDisc);
      const taxAmount = taxableAmount * (gst / 100);
      const lineTotal = taxableAmount + taxAmount;

      computedItemValue += isNaN(taxableAmount) ? 0 : taxableAmount;
      computedTaxValue += isNaN(taxAmount) ? 0 : taxAmount;

      return {
        itemId: line.item_id || null,
        itemCode: line.item_code || `ITM-${Date.now().toString().slice(-4)}`,
        itemName: line.item_name || 'Item',
        description: line.description || null,
        unit: line.unit || 'Pcs',
        orderedQuantity: isNaN(qty) ? 0 : qty,
        receivedQuantity: 0,
        unitPrice: isNaN(price) ? 0 : price,
        discountPercent: isNaN(discPct) ? 0 : discPct,
        gstRate: isNaN(gst) ? 18 : gst,
        taxAmount: isNaN(taxAmount) ? 0 : Math.round(taxAmount * 100) / 100,
        lineTotal: isNaN(lineTotal) ? 0 : Math.round(lineTotal * 100) / 100,
      };
    });

    const parsedDiscount = parseFloat(discount);
    const orderDiscount = isNaN(parsedDiscount) ? 0 : parsedDiscount;
    const computedPoTotal = Math.max(0, computedItemValue - orderDiscount + computedTaxValue);

    // Validate siteId against database to prevent Foreign Key constraint violation
    let validSiteId: string | null = null;
    if (site_id && site_id !== 'ALL') {
      const siteExists = await prisma.site.findUnique({
        where: { id: site_id },
      });
      if (siteExists && !siteExists.isDeleted) {
        validSiteId = siteExists.id;
      }
    }

    // If site_id was invalid or not found, resolve from the first item
    if (!validSiteId && items.length > 0) {
      const firstItemId = items[0].item_id || items[0].itemId;
      if (firstItemId) {
        const itm = await prisma.item.findUnique({ where: { id: firstItemId } });
        if (itm?.siteId) {
          validSiteId = itm.siteId;
        }
      }
    }

    // If still unassigned, fallback to first active site in DB
    if (!validSiteId) {
      const defaultSite = await prisma.site.findFirst({ where: { isDeleted: false } });
      if (defaultSite) {
        validSiteId = defaultSite.id;
      }
    }

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber: generatedPoNo,
        vendor: {
          connect: { id: vendor_id },
        },
        site: validSiteId ? { connect: { id: validSiteId } } : undefined,
        currency: currency || 'INR',
        linkedIndent: linked_indent_id ? { connect: { id: linked_indent_id } } : undefined,
        linkedIndentNo: linked_indent_no || null,
        issueDate: issue_date ? new Date(issue_date) : new Date(),
        expectedDeliveryDate: expected_delivery_date ? new Date(expected_delivery_date) : null,
        itemValue: isNaN(computedItemValue) ? 0 : Math.round(computedItemValue * 100) / 100,
        discount: isNaN(orderDiscount) ? 0 : orderDiscount,
        taxValue: isNaN(computedTaxValue) ? 0 : Math.round(computedTaxValue * 100) / 100,
        poTotal: isNaN(computedPoTotal) ? 0 : Math.round(computedPoTotal * 100) / 100,
        netValue: isNaN(computedPoTotal) ? 0 : Math.round(computedPoTotal * 100) / 100,
        paymentTerms: payment_terms || 'Net 30 Days',
        deliveryTerms: delivery_terms || 'Door Delivery',
        status,
        notes: notes || null,
        createdBy: created_by,
        updatedBy: updated_by,
        items: {
          create: formattedItems,
        },
        receiptSchedules: {
          create: receipt_schedules.map((sch: any, idx: number) => {
            const lotQty = parseFloat(sch.lot_quantity || 0);
            return {
              lotNumber: sch.lot_number || `LOT-${String(idx + 1).padStart(2, '0')}`,
              scheduledDate: sch.scheduled_date ? new Date(sch.scheduled_date) : new Date(),
              lotQuantity: isNaN(lotQty) ? 0 : lotQty,
              receivedQuantity: 0,
              status: 'PENDING',
              warehouseId: sch.warehouse_id || null,
              notes: sch.notes || null,
            };
          }),
        },
      },
      include: {
        vendor: true,
        site: true,
        items: true,
        receiptSchedules: true,
      },
    });

    // If linked to an indent, advance indent status to ISSUED so it moves to PO
    if (linked_indent_id) {
      await prisma.purchaseIndent.update({
        where: { id: linked_indent_id },
        data: { status: 'ISSUED' },
      }).catch((err) => console.error('Failed to update indent status to ISSUED:', err));
    }

    return NextResponse.json(po, { status: 201 });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';
