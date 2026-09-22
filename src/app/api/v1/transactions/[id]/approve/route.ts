import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const txn = await prisma.inventoryTransaction.findUnique({
      where: { id },
      include: { item: true },
    });

    if (!txn) {
      return NextResponse.json({ error: { message: 'Transaction not found' } }, { status: 404 });
    }

    // 1. Mark transaction as APPROVED
    const updatedTxn = await prisma.inventoryTransaction.update({
      where: { id },
      data: { status: 'APPROVED' },
    });

    // 2. Synchronize Live Inventory
    if (txn.itemId) {
      if (txn.direction === 'INWARD' && txn.destWarehouseId) {
        // Increment stock in destination warehouse (RM stage by default for raw materials)
        const stage = txn.item?.itemType === 'MANUFACTURED' ? 'FG' : 'RM';
        await prisma.liveInventory.upsert({
          where: {
            itemId_warehouseId_stage: {
              itemId: txn.itemId,
              warehouseId: txn.destWarehouseId,
              stage,
            },
          },
          update: {
            currentStock: { increment: txn.qty },
            onHand: { increment: txn.qty },
          },
          create: {
            itemId: txn.itemId,
            warehouseId: txn.destWarehouseId,
            stage,
            currentStock: txn.qty,
            onHand: txn.qty,
            booked: 0,
            subconQty: 0,
            reorderLevel: 50,
            maxLevel: 1000,
          },
        });
      } else if (txn.direction === 'OUTWARD' && txn.srcWarehouseId) {
        // Decrement stock in source warehouse
        const stage = txn.item?.itemType === 'MANUFACTURED' ? 'FG' : 'RM';
        const existing = await prisma.liveInventory.findUnique({
          where: {
            itemId_warehouseId_stage: {
              itemId: txn.itemId,
              warehouseId: txn.srcWarehouseId,
              stage,
            },
          },
        });
        if (existing) {
          await prisma.liveInventory.update({
            where: { id: existing.id },
            data: {
              currentStock: Math.max(0, existing.currentStock - txn.qty),
              onHand: Math.max(0, existing.onHand - txn.qty),
            },
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: updatedTxn,
      message: `Transaction ${txn.grnNo} approved and Live Inventory stock updated successfully!`,
    });
  } catch (error: any) {
    console.error('Error approving transaction:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}
