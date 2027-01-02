import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const group = await prisma.itemGroup.findFirst({
      where: { id: (await params).id, isDeleted: false },
      include: {
        _count: {
          select: { items: { where: { isDeleted: false } } },
        },
        site: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    if (!group) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Item group not found' } },
        { status: 404 }
      );
    }

    const data = {
      id: group.id,
      code: group.code,
      name: group.name,
      description: group.description,
      profile: group.profile,
      item_type: group.itemType,
      unit: group.unit,
      site_id: group.siteId,
      site: group.site,
      mandatory_expiry: group.mandatoryExpiry,
      set_nomenclature: group.setNomenclature,
      set_swappable: group.setSwappable,
      attributes: (() => {
        try {
          return JSON.parse(group.attributes || '[]');
        } catch {
          return [];
        }
      })(),
      purchase_category: group.purchaseCategory,
      sale_category: group.saleCategory,
      tolerance: group.tolerance,
      items_count: group._count.items,
      created_at: group.createdAt,
    };

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      name,
      code,
      description,
      profile,
      item_type,
      unit,
      site_id,
      mandatory_expiry,
      set_nomenclature,
      set_swappable,
      attributes,
      purchase_category,
      sale_category,
      tolerance,
    } = body;

    const existing = await prisma.itemGroup.findFirst({
      where: { id: (await params).id, isDeleted: false },
    });

    if (!existing) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Item group not found' } },
        { status: 404 }
      );
    }

    // Check code uniqueness if code is changing
    if (code && code.trim().toUpperCase() !== existing.code) {
      const dup = await prisma.itemGroup.findFirst({
        where: { code: code.trim().toUpperCase(), isDeleted: false, NOT: { id: (await params).id } },
      });
      if (dup) {
        return NextResponse.json(
          { error: { code: 'DUPLICATE', message: 'An item group with this code already exists.' } },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.itemGroup.update({
      where: { id: (await params).id },
      data: {
        ...(name && { name: name.trim() }),
        ...(code && { code: code.trim().toUpperCase() }),
        description: description?.trim() || existing.description,
        profile: profile?.trim() || null,
        itemType: item_type || null,
        unit: unit?.trim() || null,
        siteId: site_id || null,
        mandatoryExpiry: mandatory_expiry !== undefined ? Boolean(mandatory_expiry) : existing.mandatoryExpiry,
        setNomenclature: set_nomenclature !== undefined ? Boolean(set_nomenclature) : existing.setNomenclature,
        setSwappable: set_swappable !== undefined ? Boolean(set_swappable) : existing.setSwappable,
        attributes: attributes !== undefined ? JSON.stringify(attributes) : existing.attributes,
        purchaseCategory: purchase_category?.trim() || null,
        saleCategory: sale_category?.trim() || null,
        tolerance: tolerance !== undefined ? Number(tolerance) : existing.tolerance,
      },
    });

    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const existing = await prisma.itemGroup.findFirst({
      where: { id: (await params).id, isDeleted: false },
      include: { _count: { select: { items: { where: { isDeleted: false } } } } },
    });

    if (!existing) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Item group not found' } },
        { status: 404 }
      );
    }

    if (existing._count.items > 0) {
      return NextResponse.json(
        { error: { code: 'HAS_ITEMS', message: `Cannot delete: ${existing._count.items} items still linked to this group.` } },
        { status: 409 }
      );
    }

    await prisma.itemGroup.update({
      where: { id: (await params).id },
      data: { isDeleted: true },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
